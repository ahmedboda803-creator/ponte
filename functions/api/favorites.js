import { json, currentSession, isTrustedPost, readJson, fail, text } from "../_shared/auth.js";

export async function onRequestGet({ request, env }) {
  const session = await currentSession(request, env);
  if (!session) return json({ ids: [] });
  const rows = await env.DB.prepare("SELECT item_id FROM favorites WHERE user_id = ?")
    .bind(session.user.id)
    .all();
  return json({ ids: (rows.results || []).map((row) => row.item_id) });
}

export async function onRequestPost({ request, env }) {
  const session = await currentSession(request, env);
  if (!session) return fail("محتاج تسجل الدخول الأول.", 401);
  if (!isTrustedPost(request)) return fail("طلب غير صالح.", 400);
  const body = await readJson(request);
  if (!body) return fail("طلب غير صالح.", 400);

  const itemId = text(body.item_id, 60);
  if (!itemId) return fail("الصنف مش موجود.", 400);
  const on = !!body.on;
  const now = new Date().toISOString();

  if (on) {
    const item = await env.DB.prepare("SELECT id FROM items WHERE id = ?").bind(itemId).first();
    if (!item) return fail("الصنف مش موجود.", 404);
    await env.DB.prepare("INSERT OR IGNORE INTO favorites (user_id, item_id, created_at) VALUES (?, ?, ?)")
      .bind(session.user.id, itemId, now)
      .run();
  } else {
    await env.DB.prepare("DELETE FROM favorites WHERE user_id = ? AND item_id = ?")
      .bind(session.user.id, itemId)
      .run();
  }

  const rows = await env.DB.prepare("SELECT item_id FROM favorites WHERE user_id = ?")
    .bind(session.user.id)
    .all();
  return json({ ok: true, ids: (rows.results || []).map((row) => row.item_id) });
}
