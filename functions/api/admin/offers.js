import { json, ownerSession, isTrustedPost, readJson, fail, text, randomId } from "../../_shared/auth.js";

const KINDS = ["headline", "item", "bundle"];

export async function onRequestPost({ request, env }) {
  const guard = await ownerSession(request, env);
  if (guard.error) return guard.error;
  if (!isTrustedPost(request)) return fail("طلب غير صالح.", 400);
  const body = await readJson(request);
  if (!body) return fail("طلب غير صالح.", 400);

  const action = text(body.action, 20);
  const now = new Date().toISOString();

  if (action === "delete") {
    const id = text(body.id, 60);
    if (!id) return fail("العرض مش موجود.", 400);
    await env.DB.prepare("DELETE FROM offers WHERE id = ?").bind(id).run();
    return json({ ok: true, deleted: id });
  }

  if (action !== "save") return fail("طلب غير معروف.", 400);

  const title = text(body.title, 80);
  const description = text(body.body, 200);
  const kind = KINDS.indexOf(text(body.kind, 20)) >= 0 ? text(body.kind, 20) : "headline";
  const active = body.active ? 1 : 0;

  if (!title) return fail("اكتب عنوان العرض.", 400);

  const price = body.price === null || body.price === undefined || body.price === "" ? null : Number(body.price);
  const oldPrice = body.old_price === null || body.old_price === undefined || body.old_price === "" ? null : Number(body.old_price);
  for (const [label, value] of [["سعر العرض", price], ["السعر قبل الخصم", oldPrice]]) {
    if (value === null) continue;
    if (!isFinite(value) || value < 0 || value > 100000 || Math.round(value) !== value) {
      return fail(label + " لازم يكون رقم صحيح بالجنيه.", 400);
    }
  }

  const id = text(body.id, 60);
  if (id) {
    const existing = await env.DB.prepare("SELECT id FROM offers WHERE id = ?").bind(id).first();
    if (!existing) return fail("العرض مش موجود.", 404);
    await env.DB.prepare(
      "UPDATE offers SET title = ?, body = ?, kind = ?, price = ?, old_price = ?, active = ? WHERE id = ?"
    )
      .bind(title, description, kind, price, oldPrice, active, id)
      .run();
    return json({
      ok: true,
      offer: { id, title, body: description, kind, price, old_price: oldPrice, active }
    });
  }

  const newId = randomId("off");
  const maxRow = await env.DB.prepare("SELECT COALESCE(MAX(position), 0) AS max FROM offers").first();
  const position = (maxRow ? Number(maxRow.max) : 0) + 1;
  await env.DB.prepare(
    "INSERT INTO offers (id, title, body, kind, price, old_price, active, position, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
  )
    .bind(newId, title, description, kind, price, oldPrice, active, position, now)
    .run();
  return json({
    ok: true,
    offer: { id: newId, title, body: description, kind, price, old_price: oldPrice, active }
  });
}
