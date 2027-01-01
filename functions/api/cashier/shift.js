import { json, cashierSession, isTrustedPost, readJson } from "../../_shared/auth.js";

// أرقام تقفيل الشيفت: من وقت بداية الشيفت لحد دلوقتي.
export async function onRequestPost({ request, env }) {
  const guard = await cashierSession(request, env);
  if (guard.error) return guard.error;
  if (!isTrustedPost(request)) return failJson();
  const body = await readJson(request);
  if (!body) return failJson();

  const raw = typeof body.from === "string" ? body.from : "";
  const from = /^\d{4}-\d{2}-\d{2}T[\d:.]+(Z|[+-]\d{2}:?\d{2})$/.test(raw)
    ? raw
    : new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const rows = await env.DB.prepare(
    "SELECT payment, total, delivery_fee FROM orders WHERE created_at >= ? AND deleted_at IS NULL"
  )
    .bind(from)
    .all();

  const out = { from, to: new Date().toISOString(), count: 0, cash: 0, vodafone: 0, other: 0, delivery: 0, total: 0, refunded: 0, refundCount: 0, net: 0, netCash: 0 };
  (rows.results || []).forEach((row) => {
    const total = Number(row.total) || 0;
    out.count += 1;
    out.total += total;
    out.delivery += Number(row.delivery_fee) || 0;
    const method = String(row.payment || "cash");
    if (method === "vodafone_cash" || method === "vodafone") out.vodafone += total;
    else if (method === "cash" || !method) out.cash += total;
    else out.other += total;
  });

  // المرتجعات في نفس المدة بتتخصم من التقفيل.
  try {
    const found = await env.DB.prepare("SELECT amount FROM refunds WHERE created_at >= ?").bind(from).all();
    (found.results || []).forEach((row) => {
      out.refunded += Number(row.amount) || 0;
      out.refundCount += 1;
    });
  } catch (error) {
    out.refunded = 0;
    out.refundCount = 0;
  }
  out.net = out.total - out.refunded;
  out.netCash = out.cash - out.refunded;

  return json(out);
}

function failJson() {
  return json({ error: "طلب غير صالح." }, 400);
}
