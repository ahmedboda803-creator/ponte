import { randomId } from "./auth.js";

// نقاط العميل: بتتحسب مرة واحدة لما الطلب يتقفل «تم».
// المعدل من الإعدادات points_rate (كام نقطة لكل ١٠ جنيه)، والطلب المحذوف أو
// اللي من غير حساب مابياخدش نقاط. السطر في الدفتر بيشيل رقم الطلب عشان يبان.
export async function awardPointsForOrder(env, orderId) {
  try {
    const order = await env.DB.prepare(
      "SELECT id, user_id, total, status, deleted_at FROM orders WHERE id = ?"
    ).bind(orderId).first();
    if (!order || !order.user_id || order.deleted_at) return null;
    if (order.status !== "done") return null;

    const already = await env.DB.prepare(
      "SELECT id FROM points_ledger WHERE order_id = ? AND reason = 'order' LIMIT 1"
    ).bind(orderId).first();
    if (already) return null;

    let rate = 1;
    try {
      const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'points_rate'").first();
      const parsed = Number(row && row.value);
      if (isFinite(parsed) && parsed >= 0) rate = parsed;
    } catch (error) { rate = 1; }

    const points = Math.floor((Number(order.total) || 0) / 10) * rate;
    if (!(points > 0)) return null;

    await env.DB.prepare(
      "INSERT INTO points_ledger (id, user_id, order_id, points, reason, created_at) VALUES (?, ?, ?, ?, 'order', ?)"
    )
      .bind(randomId("pts"), order.user_id, order.id, points, new Date().toISOString())
      .run();
    return points;
  } catch (error) {
    // النقاط مش بتوقف أي حاجة: لو حصلت مشكلة، الطلب بيكمل عادي.
    return null;
  }
}
