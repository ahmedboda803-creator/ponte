import { json, ownerSession, isTrustedPost, readJson, fail, text, randomId } from "../../_shared/auth.js";

export async function onRequestPost({ request, env }) {
  const guard = await ownerSession(request, env);
  if (guard.error) return guard.error;
  if (!isTrustedPost(request)) return fail("طلب غير صالح.", 400);
  const body = await readJson(request);
  if (!body) return fail("طلب غير صالح.", 400);

  const action = text(body.action, 20);
  const now = new Date().toISOString();

  if (action === "reorder") {
    const order = Array.isArray(body.order) ? body.order.slice(0, 20) : [];
    if (!order.length) return fail("ترتيب غير صالح.", 400);
    const statements = order.map((id, index) =>
      env.DB.prepare("UPDATE categories SET position = ? WHERE id = ?").bind(index + 1, text(id, 60))
    );
    await env.DB.batch(statements);
    return json({ ok: true, order });
  }

  if (action === "save") {
    const name = text(body.name, 40);
    if (!name) return fail("اسم القسم مطلوب.", 400);
    const photo = typeof body.photo === "string" ? body.photo : null;
    if (photo && photo.length > 400000) return fail("الصورة كبيرة، جرب صورة أصغر.", 400);
    if (photo && photo.indexOf("data:image/") !== 0 && photo.indexOf("/assets/") !== 0) {
      return fail("صيغة الصورة مش مدعومة.", 400);
    }

    // الصورة التانية اختيارية: لو مبعوتة في الطلب بتتحفظ (أو بتتشال لو فاضية)،
    // ولو مش مبعوتة خالص بتفضل زي ما هي.
    const hasPhoto2 = Object.prototype.hasOwnProperty.call(body, "photo2");
    let photo2 = null;
    if (hasPhoto2) {
      photo2 = typeof body.photo2 === "string" && body.photo2 ? body.photo2 : null;
      if (photo2 && photo2.length > 400000) return fail("الصورة التانية كبيرة، جرب صورة أصغر.", 400);
      if (photo2 && photo2.indexOf("data:image/") !== 0 && photo2.indexOf("/assets/") !== 0) {
        return fail("صيغة الصورة التانية مش مدعومة.", 400);
      }
    }

    // القسم المخفي بيظهر في اللوحة بس ومش بيوصل للعملاء.
    const hasHidden = Object.prototype.hasOwnProperty.call(body, "hidden");
    const hidden = hasHidden && body.hidden ? 1 : 0;

    const id = text(body.id, 60);
    if (id) {
      const existing = await env.DB.prepare("SELECT id FROM categories WHERE id = ?").bind(id).first();
      if (!existing) return fail("القسم مش موجود.", 404);
      const sets = ["name = ?", "photo = ?"];
      const values = [name, photo];
      if (hasPhoto2) { sets.push("photo2 = ?"); values.push(photo2); }
      if (hasHidden) { sets.push("hidden = ?"); values.push(hidden); }
      const update = env.DB.prepare("UPDATE categories SET " + sets.join(", ") + " WHERE id = ?");
      await update.bind(...values.concat([id])).run();
      const saved = await env.DB.prepare("SELECT photo2, hidden FROM categories WHERE id = ?").bind(id).first();
      return json({
        ok: true,
        category: {
          id, name, photo,
          photo2: (saved && saved.photo2) || null,
          hidden: saved && Number(saved.hidden) ? 1 : 0
        }
      });
    }

    const newId = randomId("cat");
    const maxRow = await env.DB.prepare("SELECT COALESCE(MAX(position), 0) AS max FROM categories").first();
    const position = (maxRow ? Number(maxRow.max) : 0) + 1;
    await env.DB.prepare(
      "INSERT INTO categories (id, name, photo, photo2, hidden, position, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    )
      .bind(newId, name, photo, photo2, hidden, position, now)
      .run();
    return json({ ok: true, category: { id: newId, name, photo, photo2, hidden } });
  }

  return fail("طلب غير معروف.", 400);
}
