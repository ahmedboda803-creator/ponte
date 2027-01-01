import {
  json,
  adminSession,
  isTrustedPost,
  readJson,
  fail,
  text,
  makePasswordRecord
} from "../../_shared/auth.js";
import { readSettings, orderState } from "../menu.js";

async function ownerRow(env) {
  return env.DB.prepare(
    "SELECT id, name, phone, disabled FROM users WHERE role = 'owner' ORDER BY created_at ASC LIMIT 1"
  ).first();
}

async function saveSetting(env, key, value) {
  await env.DB.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).bind(key, value).run();
}

export async function onRequestGet({ request, env }) {
  const guard = await adminSession(request, env);
  if (guard.error) return guard.error;

  const owner = await ownerRow(env);
  const settings = await readSettings(env);
  const state = orderState(settings);
  let ownerTotp = false;
  if (owner) {
    try {
      const row = await env.DB.prepare("SELECT confirmed_at FROM totp_secrets WHERE user_id = ?").bind(owner.id).first();
      ownerTotp = !!(row && row.confirmed_at);
    } catch (error) {
      ownerTotp = false;
    }
  }
  return json({
    ok: true,
    me: { name: guard.session.user.name, role: guard.session.user.role },
    owner: owner ? { name: owner.name || "", phone: owner.phone || "", disabled: !!owner.disabled, totp: ownerTotp } : null,
    orders_enabled: settings.orders_enabled === "1",
    orders_live: state.enabled,
    closed_reason: state.enabled ? "" : state.reason
  });
}

export async function onRequestPost({ request, env }) {
  const guard = await adminSession(request, env);
  if (guard.error) return guard.error;
  if (!isTrustedPost(request)) return fail("طلب غير صالح.", 400);
  const body = await readJson(request);
  if (!body) return fail("طلب غير صالح.", 400);

  const action = text(body.action, 20);

  if (action === "password") {
    const next = typeof body.password === "string" ? body.password : "";
    if (next.length < 8) return fail("كلمة السر الجديدة لازم 8 حروف على الأقل.", 400);
    if (next.length > 200) return fail("كلمة السر طويلة أوي.", 400);
    const owner = await ownerRow(env);
    if (!owner) return fail("مفيش حساب لصاحب المطعم.", 404);
    const record = await makePasswordRecord(next);
    await env.DB.prepare(
      "UPDATE users SET password_hash = ?, password_salt = ?, password_iterations = ? WHERE id = ?"
    ).bind(record.hash, record.salt, record.iterations, owner.id).run();
    await env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(owner.id).run();
    return json({ ok: true, owner: { name: owner.name || "", phone: owner.phone || "" } });
  }

  if (action === "orders") {
    const closed = !!body.closed;
    await saveSetting(env, "orders_enabled", closed ? "0" : "1");
    await saveSetting(env, "manual_open_at", closed ? "" : new Date().toISOString());
    const settings = await readSettings(env);
    const state = orderState(settings);
    return json({ ok: true, orders_enabled: settings.orders_enabled === "1", orders_live: state.enabled });
  }

  // مسار الاسترجاع: لو صاحب المطعم فقد الموبايل، حساب المالك بيطفي التحقق بخطوتين.
  if (action === "totp-off") {
    const owner = await ownerRow(env);
    if (!owner) return fail("مفيش حساب لصاحب المطعم.", 404);
    try {
      await env.DB.prepare("DELETE FROM totp_secrets WHERE user_id = ?").bind(owner.id).run();
      await env.DB.prepare("DELETE FROM totp_recovery WHERE user_id = ?").bind(owner.id).run();
    } catch (error) { /* الجداول لسه ما اتعملتش */ }
    return json({ ok: true, totp: false });
  }

  if (action === "toggle-owner") {
    const owner = await ownerRow(env);
    if (!owner) return fail("مفيش حساب لصاحب المطعم.", 404);
    const disabled = body.disabled ? 1 : 0;
    await env.DB.prepare("UPDATE users SET disabled = ? WHERE id = ?").bind(disabled, owner.id).run();
    if (disabled) await env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(owner.id).run();
    return json({ ok: true, disabled: !!disabled });
  }

  return fail("طلب غير معروف.", 400);
}
