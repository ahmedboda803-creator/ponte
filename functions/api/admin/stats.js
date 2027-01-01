import { json, ownerSession } from "../../_shared/auth.js";

export async function onRequestGet({ request, env }) {
  const guard = await ownerSession(request, env);
  if (guard.error) return guard.error;

  const url = new URL(request.url);
  const now = new Date();
  const fallbackToday = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const fallbackWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const from = url.searchParams.get("from") || fallbackToday;
  const weekFrom = url.searchParams.get("week_from") || fallbackWeek;

  const today = await env.DB.prepare(
    "SELECT COUNT(*) AS count, COALESCE(SUM(total), 0) AS revenue "
      + "FROM orders WHERE deleted_at IS NULL AND created_at >= ?"
  )
    .bind(from)
    .first();

  const pending = await env.DB.prepare("SELECT COUNT(*) AS count FROM orders WHERE deleted_at IS NULL AND status != 'done'").first();

  const top = await env.DB.prepare(
    "SELECT json_extract(value, '$.name') AS name, "
      + "SUM(json_extract(value, '$.qty')) AS qty, "
      + "SUM(json_extract(value, '$.qty') * json_extract(value, '$.price')) AS revenue "
      + "FROM orders, json_each(orders.items_json) "
      + "WHERE orders.deleted_at IS NULL AND orders.created_at >= ? "
      + "GROUP BY name ORDER BY qty DESC LIMIT 5"
  )
    .bind(weekFrom)
    .all();

  // المرتجعات في نفس المدة: الأرقام في اللوحة بتتعرض إجمالي ومرتجع وصافي.
  let refundsToday = 0;
  let refundsCount = 0;
  try {
    const refunds = await env.DB.prepare(
      "SELECT COUNT(*) AS count, COALESCE(SUM(amount), 0) AS amount FROM refunds WHERE created_at >= ?"
    )
      .bind(from)
      .first();
    refundsToday = Number(refunds && refunds.amount) || 0;
    refundsCount = Number(refunds && refunds.count) || 0;
  } catch (error) {
    refundsToday = 0;
    refundsCount = 0;
  }

  return json({
    orders_today: Number(today && today.count) || 0,
    revenue_today: Number(today && today.revenue) || 0,
    refunds_today: refundsToday,
    refunds_count: refundsCount,
    net_today: (Number(today && today.revenue) || 0) - refundsToday,
    pending: Number(pending && pending.count) || 0,
    top_items: (top.results || []).map((row) => ({
      name: row.name || "",
      qty: Number(row.qty) || 0,
      revenue: Number(row.revenue) || 0
    }))
  });
}
