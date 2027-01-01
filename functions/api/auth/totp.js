// التحقق بخطوتين من جوه الحساب: تشغيل، تأكيد، أطفاء، وأكواد استرجاع.
// اختياري بالكامل: اللي مايشغّلوش، الدخول بتاعه بيفضل بكلمة السر بس.
import {
  fail,
  json,
  currentSession,
  isTrustedPost,
  readJson,
  text,
  verifyPassword,
  sha256Hex,
  tooManyAttempts,
  noteAttempt,
  randomId
} from "../../_shared/auth.js";
import { randomSecret, verifyTotp, otpauthUri, recoveryCode, normalizeRecovery } from "../../_shared/totp.js";

// كود الاسترجاع بيتأكد هنا بنفس طريقة تسجيل الدخول.
async function useRecoveryCode(env, userId, code) {
  const clean = normalizeRecovery(code);
  if (clean.length < 8) return false;
  try {
    const hash = await sha256Hex(clean);
    const row = await env.DB.prepare(
      "SELECT id FROM totp_recovery WHERE user_id = ? AND code_hash = ? AND used_at IS NULL LIMIT 1"
    ).bind(userId, hash).first();
    if (!row) return false;
    await env.DB.prepare("UPDATE totp_recovery SET used_at = ? WHERE id = ?").bind(Date.now(), row.id).run();
    return true;
  } catch (error) {
    return false;
  }
}

const ISSUER = "BONTE";
const RECOVERY_COUNT = 8;

async function ensureTables(env) {
  const statements = [
    "CREATE TABLE IF NOT EXISTS totp_secrets (user_id TEXT PRIMARY KEY, secret TEXT NOT NULL, confirmed_at INTEGER, created_at INTEGER)",
    "CREATE TABLE IF NOT EXISTS totp_recovery (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, code_hash TEXT NOT NULL, used_at INTEGER, created_at INTEGER)"
  ];
  for (const sql of statements) {
    try { await env.DB.prepare(sql).run(); } catch (error) { /* الجدول موجود */ }
  }
}

async function readState(env, userId) {
  let secret = null;
  let recoveryLeft = 0;
  try {
    secret = await env.DB.prepare("SELECT secret, confirmed_at FROM totp_secrets WHERE user_id = ?").bind(userId).first();
  } catch (error) { secret = null; }
  try {
    const row = await env.DB.prepare("SELECT COUNT(*) AS c FROM totp_recovery WHERE user_id = ? AND used_at IS NULL").bind(userId).first();
    recoveryLeft = row ? Number(row.c) : 0;
  } catch (error) { recoveryLeft = 0; }
  return {
    enabled: !!(secret && secret.confirmed_at),
    pending: !!(secret && !secret.confirmed_at),
    recovery_left: recoveryLeft
  };
}

async function makeRecoveryCodes(env, userId) {
  await env.DB.prepare("DELETE FROM totp_recovery WHERE user_id = ?").bind(userId).run();
  const codes = [];
  const now = Date.now();
  for (let i = 0; i < RECOVERY_COUNT; i += 1) {
    const code = recoveryCode();
    codes.push(code);
    await env.DB.prepare("INSERT INTO totp_recovery (id, user_id, code_hash, used_at, created_at) VALUES (?, ?, ?, NULL, ?)")
      .bind(randomId("rec"), userId, await sha256Hex(normalizeRecovery(code)), now)
      .run();
  }
  return codes;
}

export async function onRequestGet({ request, env }) {
  const session = await currentSession(request, env);
  if (!session) return fail("محتاج تسجل الدخول الأول.", 401);
  await ensureTables(env);
  const state = await readState(env, session.user.id);
  return json({ ok: true, totp: state });
}

export async function onRequestPost({ request, env }) {
  if (!isTrustedPost(request)) return fail("طلب غير صالح.", 400);
  const session = await currentSession(request, env);
  if (!session) return fail("محتاج تسجل الدخول الأول.", 401);
  const body = await readJson(request);
  if (!body) return fail("طلب غير صالح.", 400);
  await ensureTables(env);

  const userId = session.user.id;
  const action = text(body.action, 20);
  const limitKey = "totp:user:" + userId;

  if (action === "start") {
    if (await tooManyAttempts(env, limitKey, 10, 900)) return fail("محاولات كتير. استنى شوية وجرب تاني.", 429);
    // لو التحقق شغال ومتأكد، مش مسموح نستبدل السر من غير كلمة السر وكود حالي.
    // من غير الشرط ده، أي حد فاتح جلسة على الجهاز يقدر يبدل جهاز صاحب المطعم بجهازه.
    const state = await readState(env, userId);
    if (state.enabled) {
      return fail("التحقق بخطوتين شغال بالفعل. عشان تغيّر الجهاز، اعمله «إعادة ضبط» بكلمة السر وكود حالي.", 409);
    }
    await noteAttempt(env, limitKey);
    const secret = randomSecret();
    const label = session.user.phone || session.user.email || session.user.name || userId;
    await env.DB.prepare(
      "INSERT INTO totp_secrets (user_id, secret, confirmed_at, created_at) VALUES (?, ?, NULL, ?) "
        + "ON CONFLICT(user_id) DO UPDATE SET secret = excluded.secret, confirmed_at = NULL, created_at = excluded.created_at"
    ).bind(userId, secret, Date.now()).run();
    return json({ ok: true, secret, uri: otpauthUri(secret, label, ISSUER) });
  }

  // إعادة ضبط جهاز التحقق: كلمة السر + كود حالي (أو كود استرجاع) + السر الجديد.
  if (action === "reset") {
    const password = typeof body.password === "string" ? body.password : "";
    if (!password) return fail("اكتب كلمة السر عشان تغيّر جهاز التحقق.", 400);
    if (await tooManyAttempts(env, limitKey, 10, 900)) return fail("محاولات كتير. استنى شوية وجرب تاني.", 429);

    const state = await readState(env, userId);
    if (!state.enabled) return fail("التحقق بخطوتين مش شغال. ابدأه من الأول.", 400);

    const user = await env.DB.prepare("SELECT password_hash, password_salt, password_iterations FROM users WHERE id = ?").bind(userId).first();
    const passwordOk = user && (await verifyPassword(password, {
      hash: user.password_hash,
      salt: user.password_salt,
      iterations: user.password_iterations
    }));
    if (!passwordOk) {
      await noteAttempt(env, limitKey);
      return fail("كلمة السر مش صح.", 401);
    }

    const code = text(body.code, 30);
    if (!code) return fail("اكتب الكود الحالي من تطبيق التحقق (أو كود استرجاع).", 400);
    const row = await env.DB.prepare("SELECT secret FROM totp_secrets WHERE user_id = ?").bind(userId).first();
    let codeOk = false;
    const digits = String(code).replace(/[^0-9]/g, "");
    if (row && row.secret && digits.length === 6) codeOk = await verifyTotp(row.secret, digits);
    if (!codeOk) codeOk = await useRecoveryCode(env, userId, code);
    if (!codeOk) {
      await noteAttempt(env, limitKey);
      return fail("الكود مش صح.", 401);
    }

    await noteAttempt(env, limitKey);
    const secret = randomSecret();
    const label = session.user.phone || session.user.email || session.user.name || userId;
    await env.DB.prepare(
      "INSERT INTO totp_secrets (user_id, secret, confirmed_at, created_at) VALUES (?, ?, NULL, ?) "
        + "ON CONFLICT(user_id) DO UPDATE SET secret = excluded.secret, confirmed_at = NULL, created_at = excluded.created_at"
    ).bind(userId, secret, Date.now()).run();
    await env.DB.prepare("DELETE FROM totp_recovery WHERE user_id = ?").bind(userId).run();
    return json({ ok: true, secret, uri: otpauthUri(secret, label, ISSUER) });
  }

  if (action === "confirm") {
    if (await tooManyAttempts(env, limitKey, 10, 900)) return fail("محاولات كتير. استنى شوية وجرب تاني.", 429);
    const row = await env.DB.prepare("SELECT secret FROM totp_secrets WHERE user_id = ?").bind(userId).first();
    if (!row || !row.secret) return fail("ابدأ التشغيل الأول.", 400);
    if (!(await verifyTotp(row.secret, text(body.code, 12)))) {
      await noteAttempt(env, limitKey);
      return fail("الكود مش صح. اتأكد من الساعة في الموبايل وجرب تاني.", 400);
    }
    await env.DB.prepare("UPDATE totp_secrets SET confirmed_at = ? WHERE user_id = ?").bind(Date.now(), userId).run();
    const codes = await makeRecoveryCodes(env, userId);
    return json({ ok: true, enabled: true, codes });
  }

  if (action === "disable") {
    const password = typeof body.password === "string" ? body.password : "";
    if (!password) return fail("اكتب كلمة السر عشان توقف التحقق بخطوتين.", 400);
    if (await tooManyAttempts(env, limitKey, 10, 900)) return fail("محاولات كتير. استنى شوية وجرب تاني.", 429);
    const user = await env.DB.prepare("SELECT password_hash, password_salt, password_iterations FROM users WHERE id = ?").bind(userId).first();
    const ok = user && (await verifyPassword(password, {
      hash: user.password_hash,
      salt: user.password_salt,
      iterations: user.password_iterations
    }));
    if (!ok) {
      await noteAttempt(env, limitKey);
      return fail("كلمة السر مش صح.", 401);
    }
    await env.DB.prepare("DELETE FROM totp_secrets WHERE user_id = ?").bind(userId).run();
    await env.DB.prepare("DELETE FROM totp_recovery WHERE user_id = ?").bind(userId).run();
    return json({ ok: true, enabled: false });
  }

  if (action === "recovery") {
    const password = typeof body.password === "string" ? body.password : "";
    if (!password) return fail("اكتب كلمة السر عشان تطلع أكواد استرجاع جديدة.", 400);
    if (await tooManyAttempts(env, limitKey, 10, 900)) return fail("محاولات كتير. استنى شوية وجرب تاني.", 429);
    const state = await readState(env, userId);
    if (!state.enabled) return fail("التحقق بخطوتين مش شغال.", 400);
    const user = await env.DB.prepare("SELECT password_hash, password_salt, password_iterations FROM users WHERE id = ?").bind(userId).first();
    const ok = user && (await verifyPassword(password, {
      hash: user.password_hash,
      salt: user.password_salt,
      iterations: user.password_iterations
    }));
    if (!ok) {
      await noteAttempt(env, limitKey);
      return fail("كلمة السر مش صح.", 401);
    }
    const codes = await makeRecoveryCodes(env, userId);
    return json({ ok: true, codes });
  }

  return fail("طلب غير معروف.", 400);
}
