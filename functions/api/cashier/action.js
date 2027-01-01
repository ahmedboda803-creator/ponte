import { json, cashierSession, isTrustedPost, readJson, fail, text, randomId } from "../../_shared/auth.js";
import { awardPointsForOrder } from "../../_shared/points.js";

const STATUSES = ["new", "preparing", "ready", "on_the_way", "done"];

// قبول الطلب، تغيير حالته، أو رفضه. الرفض حذف خفي زي اللوحة بالظبط.
export async function onRequestPost({ request, env }) {
  const guard = await cashierSession(request, env);
  if (guard.error) return guard.error;
  if (!isTrustedPost(request)) return fail("طلب غير صالح.", 400);
  const body = await readJson(request);
  if (!body) return fail("طلب غير صالح.", 400);

  const action = text(body.action, 20);
  const id = text(body.id, 60);
  if (!id) return fail("الطلب مش موجود.", 400);

  const user = (guard.session && guard.session.user) || {};
  const who = text(user.name || user.phone || user.id || "", 80) || "صاحب المطعم";

  if (action === "reject") {
    const existing = await env.DB.prepare("SELECT id, deleted_at FROM orders WHERE id = ?").bind(id).first();
    if (!existing) return fail("الطلب مش موجود.", 404);
    if (existing.deleted_at) return json({ ok: true, id, deleted_at: existing.deleted_at });
    const now = new Date().toISOString();
    await env.DB.prepare("UPDATE orders SET deleted_at = ?, deleted_by = ? WHERE id = ?")
      .bind(now, "الكاشير · " + who, id)
      .run();
    return json({ ok: true, id, deleted_at: now });
  }

  if (action === "status") {
    const status = text(body.status, 20);
    if (STATUSES.indexOf(status) < 0) return fail("حالة غير معروفة.", 400);
    const existing = await env.DB.prepare("SELECT id, status, deleted_at FROM orders WHERE id = ?").bind(id).first();
    if (!existing) return fail("الطلب مش موجود.", 404);
    if (existing.deleted_at) return fail("الطلب ده مرفوض.", 400);
    if (existing.status !== status) {
      const now = new Date().toISOString();
      await env.DB.prepare("UPDATE orders SET status = ? WHERE id = ?").bind(status, id).run();
      await env.DB.prepare("INSERT INTO order_events (id, order_id, status, at) VALUES (?, ?, ?, ?)")
        .bind(randomId("evt"), id, status, now)
        .run();
      // لما الطلب يتقفل «تم» من الكاشير، العميل بياخد نقاطه.
      if (status === "done") await awardPointsForOrder(env, id);
    }
    return json({ ok: true, id, status });
  }

  return fail("طلب غير معروف.", 400);
}
