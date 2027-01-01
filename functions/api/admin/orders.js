import { json, ownerSession, isTrustedPost, readJson, fail, text, randomId } from "../../_shared/auth.js";
import { awardPointsForOrder } from "../../_shared/points.js";

const STATUSES = ["new", "preparing", "ready", "on_the_way", "done"];

export async function onRequestGet({ request, env }) {
  const guard = await ownerSession(request, env);
  if (guard.error) return guard.error;

  const rows = await env.DB.prepare(
    "SELECT id, items_json, note, total, status, fulfillment, created_at, customer_name, customer_phone, address, payment, area, delivery_fee, deleted_at, deleted_by, source "
      + "FROM orders ORDER BY created_at DESC LIMIT 100"
  ).all();
  const orders = rows.results || [];

  const events = {};
  if (orders.length) {
    const placeholders = orders.map(() => "?").join(", ");
    const eventRows = await env.DB.prepare(
      `SELECT order_id, status, at FROM order_events WHERE order_id IN (${placeholders}) ORDER BY at ASC`
    )
      .bind(...orders.map((row) => row.id))
      .all();
    (eventRows.results || []).forEach((event) => {
      (events[event.order_id] = events[event.order_id] || []).push(event);
    });
  }

  const shaped = orders.map((row) => {
    let items = [];
    try { items = JSON.parse(row.items_json); } catch (error) { items = []; }
    return {
      id: row.id,
      items,
      note: row.note || "",
      total: Number(row.total) || 0,
      status: row.status,
      fulfillment: row.fulfillment || "delivery",
      created_at: row.created_at,
      source: row.source || "customer",
      customer_name: row.customer_name || "",
      customer_phone: row.customer_phone || "",
      address: row.address || "",
      payment: row.payment || "cash",
      area: row.area || "",
      delivery_fee: Number(row.delivery_fee) || 0,
      deleted_at: row.deleted_at || null,
      deleted_by: row.deleted_by || null,
      history: (events[row.id] || []).map((event) => ({ status: event.status, at: event.at }))
    };
  });

  return json({
    orders: shaped,
    fresh: shaped.filter((order) => order.status !== "done" && !order.deleted_at).length
  });
}

export async function onRequestPost({ request, env }) {
  const guard = await ownerSession(request, env);
  if (guard.error) return guard.error;
  if (!isTrustedPost(request)) return fail("طلب غير صالح.", 400);
  const body = await readJson(request);
  if (!body) return fail("طلب غير صالح.", 400);

  const action = text(body.action, 20);
  const id = text(body.id, 60);
  if (!id) return fail("الطلب مش موجود.", 400);

  // الحذف بقى خفي (soft delete): الصف بيفضل في القاعدة ومش بيتشال،
  // بيتعلّم بتاريخ الحذف ومين حذفه، وبيختفي من عند العميل ومن الأرقام.
  if (action === "delete") {
    const existing = await env.DB.prepare("SELECT id, deleted_at FROM orders WHERE id = ?").bind(id).first();
    if (!existing) return fail("الطلب مش موجود.", 404);
    if (existing.deleted_at) return json({ ok: true, deleted: id, deleted_at: existing.deleted_at, already: true });
    const now = new Date().toISOString();
    const user = (guard.session && guard.session.user) || {};
    const who = text(user.name || user.phone || user.id || "", 80) || "صاحب المطعم";
    await env.DB.prepare("UPDATE orders SET deleted_at = ?, deleted_by = ? WHERE id = ?")
      .bind(now, who, id)
      .run();
    return json({ ok: true, deleted: id, deleted_at: now, deleted_by: who });
  }

  if (action === "status") {
    const status = text(body.status, 20);
    if (STATUSES.indexOf(status) < 0) return fail("حالة غير معروفة.", 400);
    const existing = await env.DB.prepare("SELECT id, status FROM orders WHERE id = ?").bind(id).first();
    if (!existing) return fail("الطلب مش موجود.", 404);
    if (existing.status !== status) {
      const now = new Date().toISOString();
      await env.DB.prepare("UPDATE orders SET status = ? WHERE id = ?").bind(status, id).run();
      await env.DB.prepare("INSERT INTO order_events (id, order_id, status, at) VALUES (?, ?, ?, ?)")
        .bind(randomId("evt"), id, status, now)
        .run();
      if (status === "done") await awardPointsForOrder(env, id);
    }
    return json({ ok: true, id, status });
  }

  return fail("طلب غير معروف.", 400);
}
