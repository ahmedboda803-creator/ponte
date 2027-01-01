// تاب «الأخطاء» في اللوحة: آخر الأخطاء اللي حصلت على السيرفر.
import { json, fail, ownerSession, isTrustedPost, readJson, text } from "../../_shared/auth.js";

export async function onRequestGet({ request, env }) {
  const guard = await ownerSession(request, env);
  if (guard.error) return guard.error;

  let rows = [];
  let count24 = 0;
  let count7d = 0;
  try {
    const result = await env.DB.prepare(
      "SELECT at, where_path, method, message, ip FROM error_log ORDER BY at DESC LIMIT 50"
    ).all();
    rows = result.results || [];
  } catch (error) {
    rows = [];
  }
  try {
    const day = await env.DB.prepare("SELECT COUNT(*) AS c FROM error_log WHERE at > ?").bind(Date.now() - 86400000).first();
    count24 = day ? Number(day.c) : 0;
    const week = await env.DB.prepare("SELECT COUNT(*) AS c FROM error_log WHERE at > ?").bind(Date.now() - 7 * 86400000).first();
    count7d = week ? Number(week.c) : 0;
  } catch (error) {
    count24 = 0;
    count7d = 0;
  }

  return json({
    ok: true,
    count24,
    count7d,
    errors: rows.map((row) => ({
      at: Number(row.at) || 0,
      path: row.where_path || "",
      method: row.method || "",
      message: row.message || "",
      ip: row.ip || ""
    }))
  });
}

export async function onRequestPost({ request, env }) {
  const guard = await ownerSession(request, env);
  if (guard.error) return guard.error;
  if (!isTrustedPost(request)) return fail("طلب غير صالح.", 400);
  const body = await readJson(request);
  if (!body) return fail("طلب غير صالح.", 400);
  const action = text(body.action, 20);
  if (action === "prune") {
    // تنضيف الأخطاء الأقدم من ٣٠ يوم، عشان الجدول ما يكبرش.
    const removed = await env.DB.prepare("DELETE FROM error_log WHERE at < ?").bind(Date.now() - 30 * 86400000).run();
    return json({ ok: true, removed: (removed && removed.meta && removed.meta.changes) || 0 });
  }
  return fail("طلب غير معروف.", 400);
}
