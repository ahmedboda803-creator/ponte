import {
  fail,
  json,
  isTrustedPost,
  readJson,
  text,
  tooManyAttempts,
  noteAttempt,
  clearAttempts,
  createSession,
  sessionCookie,
  verifyPassword,
  clientKey,
  sha256Hex
} from "../../_shared/auth.js";
import { verifyTotp, normalizeRecovery } from "../../_shared/totp.js";

export function normalizePhone(value) {
  let digits = String(value || "").replace(/[^0-9]/g, "");
  if (!digits) return "";
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = "20" + digits.slice(1);
  return digits;
}

// ---------- التحقق بخطوتين ----------
// التوكن اللي بين الرقم السري والكود: موقّع بمفتاح مشتق من كلمة السر المشفّرة،
// وعمره ٥ دقايق، فما ينفعش حد يعدّي المرحلة الأولى لوحده للأبد.
const CHALLENGE_MS = 5 * 60 * 1000;

function b64url(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function challengeSignature(user, exp) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(String(user.password_hash || "bonde")),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(user.id + "|" + exp));
  return b64url(new Uint8Array(signature));
}

async function makeChallenge(user) {
  const exp = Date.now() + CHALLENGE_MS;
  return exp + "." + (await challengeSignature(user, exp));
}

async function readChallenge(user, value) {
  const parts = String(value || "").split(".");
  if (parts.length !== 2) return false;
  const exp = Number(parts[0]);
  if (!exp || exp < Date.now()) return false;
  return (await challengeSignature(user, exp)) === parts[1];
}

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

// بترجع رد جاهز لو الحساب مشغّل التحقق بخطوتين والكود لسه ما اتأكدش.
async function totpGate(env, user, body, ip) {
  let row = null;
  try {
    row = await env.DB.prepare("SELECT secret, confirmed_at FROM totp_secrets WHERE user_id = ?").bind(user.id).first();
  } catch (error) {
    // قاعدة البيانات وقعت: بنقفل الدخول بدل ما نعديه من غير كود.
    // الاستثناء الوحيد إن الجدول نفسه مش موجود (قاعدة جديدة)، وساعتها مفيش سر متسجل أصلاً.
    let tableExists = true;
    try {
      const table = await env.DB.prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'totp_secrets'"
      ).first();
      tableExists = !!table;
    } catch (error2) {
      tableExists = true;
    }
    if (tableExists) return fail("مش عارفين نتأكد من التحقق بخطوتين دلوقتي. جرب تاني بعد شوية.", 503);
    row = null;
  }
  if (!row || !row.confirmed_at) return null;

  const code = text(body.code, 30);
  if (!code) return json({ totp_required: true, challenge: await makeChallenge(user) }, 200);

  if (!(await readChallenge(user, body.challenge))) return fail("الجلسة انتهت. جرب تدخل تاني.", 401);

  const limitKey = "totp:user:" + user.id;
  if (await tooManyAttempts(env, limitKey, 10, 900)) {
    return fail("محاولات كتير. استنى ربع ساعة وجرب تاني.", 429);
  }

  const digits = String(code).replace(/[^0-9]/g, "");
  let ok = digits.length === 6 ? await verifyTotp(row.secret, digits) : false;
  if (!ok) ok = await useRecoveryCode(env, user.id, code);
  if (!ok) {
    await noteAttempt(env, limitKey);
    return fail("الكود مش صح.", 401);
  }
  return null;
}

export async function onRequestPost({ request, env }) {
  if (!isTrustedPost(request)) return fail("طلب غير صالح.", 400);
  const body = await readJson(request);
  if (!body) return fail("طلب غير صالح.", 400);

  const identifier = text(body.identifier, 120).toLowerCase();
  const password = typeof body.password === "string" ? body.password : "";
  if (!identifier || !password) return fail("اكتب الموبايل أو الإيميل وكلمة السر.", 400);
  if (password.length > 200) return fail("البيانات مش صح.", 401);

  const ip = clientKey(request);
  const byIp = `login:ip:${ip}`;
  const byUser = `login:user:${ip}:${identifier}`;
  if ((await tooManyAttempts(env, byIp, 25, 900)) || (await tooManyAttempts(env, byUser, 6, 900))) {
    return fail("محاولات دخول كتير. استنى ربع ساعة وجرب تاني.", 429);
  }

  const phone = normalizePhone(identifier);
  const user = await env.DB.prepare(
    "SELECT id, name, role, phone, email, address, password_hash, password_salt, password_iterations, disabled FROM users WHERE lower(email) = ? OR (phone IS NOT NULL AND phone = ?) LIMIT 1"
  )
    .bind(identifier, phone)
    .first();

  if (!user || user.disabled) {
    await noteAttempt(env, byIp);
    await noteAttempt(env, byUser);
    return fail("البيانات مش صح.", 401);
  }

  // قفل الحساب نفسه: ٣٠ محاولة غلط في ربع ساعة بتقفل الحساب ١٥ دقيقة،
  // حتى لو المحاولات جاية من عناوين IP مختلفة.
  const byAccount = `login:acct:${user.id}`;
  if (await tooManyAttempts(env, byAccount, 30, 900)) {
    return fail("الحساب مقفول مؤقتًا بسبب محاولات دخول غلط كتير. استنى ربع ساعة وجرب تاني.", 429);
  }

  const ok = await verifyPassword(password, {
    hash: user.password_hash,
    salt: user.password_salt,
    iterations: user.password_iterations
  });
  if (!ok) {
    await noteAttempt(env, byIp);
    await noteAttempt(env, byUser);
    await noteAttempt(env, byAccount);
    return fail("البيانات مش صح.", 401);
  }

  const gate = await totpGate(env, user, body, ip);
  if (gate) return gate;

  await clearAttempts(env, byUser);
  await clearAttempts(env, byAccount);
  const token = await createSession(env, user.id, request);
  return json(
    { role: user.role, name: user.name, phone: user.phone || null, email: user.email || null },
    200,
    { "set-cookie": sessionCookie(token) }
  );
}
