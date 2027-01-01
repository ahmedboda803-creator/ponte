import { json, cashierSession, isTrustedPost, readJson, fail, text, randomId } from "../../_shared/auth.js";

// المرتجعات: فلوس بتخرج من الدرج بعد ما الطلب اتحسب.
// مفيش بوابة دفع في المطعم، فالسطر ده مجرد تسجيل للكاش اللي رجع للعميل،
// وبيدخل في تقفيل الشيفت كخصم.

export async function onRequestGet({ request, env }) {
  const guard = await cashierSession(request, env);
  if (guard.error) return guard.error;

  const url = new URL(request.url);
  const raw = url.searchParams.get("since") || "";
  const since = /^\d{4}-\d{2}-\d{2}T[\d:.]+(Z|[+-]\d{2}:?\d{2})$/.test(raw)
    ? raw
    : new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  let rows = [];
  try {
    const found = await env.DB.prepare(
      "SELECT id, order_id, amount, reason, created_by, created_at FROM refunds WHERE created_at >= ? ORDER BY created_at DESC LIMIT 300"
    )
      .bind(since)
      .all();
    rows = found.results || [];
  } catch (error) {
    // الجدول لسه ما اتعملش: بنرجّع فاضي بدل ما نكسر الشاشة.
    rows = [];
  }

  const refunds = rows.map((row) => ({
    id: row.id,
    order_id: row.order_id || "",
    amount: Number(row.amount) || 0,
    reason: row.reason || "",
    created_by: row.created_by || "",
    created_at: row.created_at
  }));

  return json({
    since,
    count: refunds.length,
    total: refunds.reduce((sum, row) => sum + row.amount, 0),
    refunds
  });
}

export async function onRequestPost({ request, env }) {
  const guard = await cashierSession(request, env);
  if (guard.error) return guard.error;
  if (!isTrustedPost(request)) return fail("طلب غير صالح.", 400);
  const body = await readJson(request);
  if (!body) return fail("طلب غير صالح.", 400);

  const orderId = text(body.order_id, 60);
  const reason = text(body.reason, 200);
  const user = (guard.session && guard.session.user) || {};
  const who = text(user.name || user.phone || user.id || "", 80) || "صاحب المطعم";

  let order = null;
  let already = 0;
  if (orderId) {
    order = await env.DB.prepare("SELECT id, total, deleted_at FROM orders WHERE id = ?").bind(orderId).first();
    if (!order) return fail("الطلب مش موجود.", 404);
    try {
      const sum = await env.DB.prepare("SELECT COALESCE(SUM(amount), 0) AS amount FROM refunds WHERE order_id = ?")
        .bind(orderId)
        .first();
      already = Number(sum && sum.amount) || 0;
    } catch (error) {
      already = 0;
    }
  }

  const remaining = order ? Math.max(0, (Number(order.total) || 0) - already) : 0;

  // لو الكاشير بعت مبلغ، بنستخدمه. لو سابه فاضي، بنرجّع الباقي من الطلب كله.
  let amount = Number(body.amount);
  if (!isFinite(amount) || amount <= 0) amount = remaining;
  amount = Math.round(amount * 100) / 100;

  if (!(amount > 0)) return fail("اكتب مبلغ المرتجع.", 400);
  if (order && amount > remaining + 0.001) {
    return fail("المبلغ أكبر من الباقي من الطلب (" + remaining + " ج.م).", 400);
  }
  if (!order && amount > 100000) return fail("المبلغ كبير أوي.", 400);

  const id = randomId("rfd");
  const now = new Date().toISOString();
  const by = "الكاشير · " + who;

  await env.DB.prepare(
    "INSERT INTO refunds (id, order_id, amount, reason, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)"
  )
    .bind(id, orderId || null, amount, reason, by, now)
    .run();

  return json({
    ok: true,
    refund: { id, order_id: orderId || "", amount, reason, created_by: by, created_at: now },
    order: order
      ? { id: order.id, refunded: Math.round((already + amount) * 100) / 100, remaining: Math.max(0, Math.round((remaining - amount) * 100) / 100) }
      : null
  });
}
