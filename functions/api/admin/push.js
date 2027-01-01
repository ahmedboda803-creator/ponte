import { json, ownerSession, isTrustedPost, readJson, fail, text } from "../../_shared/auth.js";
import { sendPush } from "../../_shared/push.js";

export async function onRequestGet({ request, env }) {
  const guard = await ownerSession(request, env);
  if (guard.error) return guard.error;

  const rows = await env.DB.prepare("SELECT key, value FROM settings WHERE key = 'vapid_public'").all();
  const publicKey = (rows.results || [])[0] ? (rows.results || [])[0].value : "";
  const count = await env.DB.prepare("SELECT COUNT(*) AS count FROM push_subs").first();
  return json({ ok: true, public_key: publicKey || "", devices: Number(count && count.count) || 0 });
}

export async function onRequestPost({ request, env }) {
  const guard = await ownerSession(request, env);
  if (guard.error) return guard.error;
  if (!isTrustedPost(request)) return fail("طلب غير صالح.", 400);
  const body = await readJson(request);
  if (!body) return fail("طلب غير صالح.", 400);

  const action = text(body.action, 20);

  if (action === "subscribe") {
    const sub = body.subscription || {};
    const endpoint = text(sub.endpoint, 600);
    if (!endpoint || endpoint.indexOf("https://") !== 0) return fail("الاشتراك مش صح.", 400);
    const keys = sub.keys || {};
    const now = new Date().toISOString();
    await env.DB.prepare(
      "INSERT INTO push_subs (endpoint, p256dh, auth, created_at) VALUES (?, ?, ?, ?) "
        + "ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth"
    )
      .bind(endpoint, text(keys.p256dh, 200) || null, text(keys.auth, 100) || null, now)
      .run();
    const count = await env.DB.prepare("SELECT COUNT(*) AS count FROM push_subs").first();
    return json({ ok: true, devices: Number(count && count.count) || 0 });
  }

  if (action === "unsubscribe") {
    const endpoint = text(body.endpoint, 600);
    if (endpoint) await env.DB.prepare("DELETE FROM push_subs WHERE endpoint = ?").bind(endpoint).run();
    const count = await env.DB.prepare("SELECT COUNT(*) AS count FROM push_subs").first();
    return json({ ok: true, devices: Number(count && count.count) || 0 });
  }

  if (action === "test") {
    const result = await sendPush(env, { ttl: 600 });
    return json({ ok: true, result });
  }

  return fail("طلب غير معروف.", 400);
}
