import { json, currentSession, fail } from "../_shared/auth.js";

export async function onRequestGet({ request, env }) {
  const session = await currentSession(request, env);
  if (!session) return fail("محتاج تسجل الدخول الأول.", 401);

  const rows = await env.DB.prepare(
    "SELECT id, order_id, points, reason, created_at FROM points_ledger WHERE user_id = ? ORDER BY created_at DESC LIMIT 50"
  )
    .bind(session.user.id)
    .all();
  const entries = (rows.results || []).map((row) => ({
    id: row.id,
    order_id: row.order_id || null,
    points: Number(row.points) || 0,
    reason: row.reason,
    created_at: row.created_at
  }));
  const balance = entries.reduce((sum, entry) => sum + entry.points, 0);
  const rateRow = await env.DB.prepare("SELECT value FROM settings WHERE key = 'points_rate'").first();
  return json({ balance, entries, rate: Number(rateRow && rateRow.value) || 0 });
}
