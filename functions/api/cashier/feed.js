import { json, cashierSession } from "../../_shared/auth.js";

// الطلبات اللي الكاشير بيسأل عليها كل كام ثانية.
// بيرجّع طلبات اليوم كله (من أول اليوم بتوقيت اللابتوب) عشان الشاشة تفضل كاملة بعد أي refresh.
export async function onRequestGet({ request, env }) {
  const guard = await cashierSession(request, env);
  if (guard.error) return guard.error;

  const url = new URL(request.url);
  const raw = url.searchParams.get("since") || "";
  const since = /^\d{4}-\d{2}-\d{2}T[\d:.]+(Z|[+-]\d{2}:?\d{2})$/.test(raw)
    ? raw
    : new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const rows = await env.DB.prepare(
    "SELECT id, items_json, note, total, status, fulfillment, created_at, customer_name, customer_phone, address, payment, area, delivery_fee, deleted_at, deleted_by, source "
      + "FROM orders WHERE created_at >= ? ORDER BY created_at DESC LIMIT 300"
  )
    .bind(since)
    .all();

  const orders = (rows.results || []).map((row) => {
    let items = [];
    try { items = JSON.parse(row.items_json); } catch (error) { items = []; }
    return {
      id: row.id,
      items: (items || []).map((line) => ({
        name: line.name || "",
        qty: Number(line.qty) || 0,
        price: Number(line.price) || 0
      })),
      note: row.note || "",
      total: Number(row.total) || 0,
      status: row.status,
      fulfillment: row.fulfillment || "delivery",
      created_at: row.created_at,
      customer_name: row.customer_name || "",
      customer_phone: row.customer_phone || "",
      address: row.address || "",
      payment: row.payment || "cash",
      area: row.area || "",
      delivery_fee: Number(row.delivery_fee) || 0,
      deleted_at: row.deleted_at || null,
      deleted_by: row.deleted_by || null,
      source: row.source || "customer"
    };
  });

  // المرتجعات بتوصل مع نفس الطلب عشان الشاشة تعرف تعرض «مرتجع» على الطلب
  // من غير ما تعمل طلب شبكة زيادة كل ٤ ثواني.
  let refunds = [];
  try {
    const found = await env.DB.prepare(
      "SELECT id, order_id, amount, reason, created_at FROM refunds WHERE created_at >= ? ORDER BY created_at DESC LIMIT 300"
    )
      .bind(since)
      .all();
    refunds = (found.results || []).map((row) => ({
      id: row.id,
      order_id: row.order_id || "",
      amount: Number(row.amount) || 0,
      reason: row.reason || "",
      created_at: row.created_at
    }));
  } catch (error) {
    refunds = [];
  }

  return json({ serverTime: new Date().toISOString(), since, orders, refunds });
}
