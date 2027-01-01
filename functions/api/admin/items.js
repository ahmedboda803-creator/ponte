import { json, ownerSession, isTrustedPost, readJson, fail, text, randomId } from "../../_shared/auth.js";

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
    if (!id) return fail("الصنف مش موجود.", 400);
    await env.DB.prepare("DELETE FROM items WHERE id = ?").bind(id).run();
    return json({ ok: true, deleted: id });
  }

  if (action === "reorder") {
    const order = Array.isArray(body.order) ? body.order.slice(0, 200) : [];
    const ids = order.map((row) => text(row, 60)).filter(Boolean);
    if (!ids.length) return fail("مفيش ترتيب جديد.", 400);
    const statements = ids.map((id, index) =>
      env.DB.prepare("UPDATE items SET position = ? WHERE id = ?").bind(index + 1, id)
    );
    await env.DB.batch(statements);
    return json({ ok: true, order: ids });
  }

  if (action !== "save") return fail("طلب غير معروف.", 400);

  const categoryId = text(body.category_id, 60);
  const name = text(body.name, 80);
  const description = text(body.description, 160);
  const price = Number(body.price);
  const available = body.available ? 1 : 0;

  if (!categoryId) return fail("اختار القسم الأول.", 400);
  if (!name) return fail("اسم الصنف مطلوب.", 400);
  if (!isFinite(price) || price < 0 || price > 100000 || Math.round(price) !== price) {
    return fail("السعر لازم يكون رقم صحيح بالجنيه.", 400);
  }

  const category = await env.DB.prepare("SELECT id FROM categories WHERE id = ?").bind(categoryId).first();
  if (!category) return fail("القسم مش موجود.", 400);

  const id = text(body.id, 60);
  if (id) {
    const existing = await env.DB.prepare("SELECT id FROM items WHERE id = ?").bind(id).first();
    if (!existing) return fail("الصنف مش موجود.", 404);
    await env.DB.prepare(
      "UPDATE items SET category_id = ?, name = ?, description = ?, price = ?, available = ? WHERE id = ?"
    )
      .bind(categoryId, name, description, Math.round(price), available, id)
      .run();
    return json({
      ok: true,
      item: { id, category_id: categoryId, name, description, price: Math.round(price), available }
    });
  }

  const newId = randomId("itm");
  const maxRow = await env.DB.prepare("SELECT COALESCE(MAX(position), 0) AS max FROM items WHERE category_id = ?")
    .bind(categoryId)
    .first();
  const position = (maxRow ? Number(maxRow.max) : 0) + 1;
  await env.DB.prepare(
    "INSERT INTO items (id, category_id, name, description, price, available, position, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
  )
    .bind(newId, categoryId, name, description, Math.round(price), available, position, now)
    .run();
  return json({
    ok: true,
    item: { id: newId, category_id: categoryId, name, description, price: Math.round(price), available }
  });
}
