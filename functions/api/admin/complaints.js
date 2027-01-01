import { json, ownerSession, isTrustedPost, readJson, fail, text } from "../../_shared/auth.js";

export async function onRequestGet({ request, env }) {
  const guard = await ownerSession(request, env);
  if (guard.error) return guard.error;
  const rows = await env.DB.prepare(
    "SELECT id, name, phone, order_id, message, status, created_at FROM complaints ORDER BY created_at DESC LIMIT 100"
  ).all();
  const complaints = (rows.results || []).map((row) => ({
    id: row.id,
    name: row.name || "",
    phone: row.phone || "",
    order_id: row.order_id || "",
    message: row.message,
    status: row.status,
    created_at: row.created_at
  }));
  return json({ complaints, fresh: complaints.filter((row) => row.status !== "done").length });
}

export async function onRequestPost({ request, env }) {
  const guard = await ownerSession(request, env);
  if (guard.error) return guard.error;
  if (!isTrustedPost(request)) return fail("طلب غير صالح.", 400);
  const body = await readJson(request);
  if (!body) return fail("طلب غير صالح.", 400);

  const action = text(body.action, 20);
  const id = text(body.id, 60);
  if (!id) return fail("الشكوى مش موجودة.", 400);

  if (action === "delete") {
    await env.DB.prepare("DELETE FROM complaints WHERE id = ?").bind(id).run();
    return json({ ok: true, deleted: id });
  }
  if (action === "status") {
    const status = text(body.status, 20) === "done" ? "done" : "new";
    await env.DB.prepare("UPDATE complaints SET status = ? WHERE id = ?").bind(status, id).run();
    return json({ ok: true, id, status });
  }
  return fail("طلب غير معروف.", 400);
}
