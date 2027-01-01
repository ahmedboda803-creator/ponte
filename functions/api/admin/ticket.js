import { json, ownerSession, fail } from "../../_shared/auth.js";

export async function onRequestGet({ request, env }) {
  const guard = await ownerSession(request, env);
  if (guard.error) return guard.error;

  const url = new URL(request.url);
  const id = url.searchParams.get("id") || "";
  if (!id) return fail("الطلب مش موجود.", 400);

  const row = await env.DB.prepare(
    "SELECT id, created_at, status, fulfillment, customer_name, customer_phone, address, note, total, items_json, payment, area, delivery_fee "
      + "FROM orders WHERE id = ?"
  )
    .bind(id)
    .first();
  if (!row) return fail("الطلب مش موجود.", 404);

  let items = [];
  try { items = JSON.parse(row.items_json); } catch (error) { items = []; }

  return json({
    order: {
      id: row.id,
      code: String(row.id).slice(-6).toUpperCase(),
      created_at: row.created_at,
      status: row.status,
      fulfillment: row.fulfillment || "delivery",
      customer_name: row.customer_name || "",
      customer_phone: row.customer_phone || "",
      address: row.address || "",
      note: row.note || "",
      payment: row.payment || "cash",
      area: row.area || "",
      delivery_fee: Number(row.delivery_fee) || 0,
      total: Number(row.total) || 0,
      items
    }
  });
}
