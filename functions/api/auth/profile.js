import { json, currentSession, isTrustedPost, readJson, fail, text } from "../../_shared/auth.js";
import { normalizePhone } from "./login.js";

export async function onRequestPost({ request, env }) {
  const session = await currentSession(request, env);
  if (!session) return fail("محتاج تسجل الدخول الأول.", 401);
  if (!isTrustedPost(request)) return fail("طلب غير صالح.", 400);
  const body = await readJson(request);
  if (!body) return fail("طلب غير صالح.", 400);

  const name = text(body.name, 60);
  const address = text(body.address, 200);
  const phoneRaw = text(body.phone, 30);

  if (name.length < 2) return fail("اكتب اسمك.", 400);

  let phone = session.user.phone;
  if (phoneRaw && normalizePhone(phoneRaw) !== phone) {
    const normalized = normalizePhone(phoneRaw);
    if (normalized.length < 10 || normalized.length > 15) return fail("رقم الموبايل مش صح.", 400);
    const clash = await env.DB.prepare("SELECT id FROM users WHERE phone = ? AND id != ?")
      .bind(normalized, session.user.id)
      .first();
    if (clash) return fail("الرقم ده متسجل لحساب تاني.", 409);
    phone = normalized;
  }

  await env.DB.prepare("UPDATE users SET name = ?, phone = ?, address = ? WHERE id = ?")
    .bind(name, phone, address || null, session.user.id)
    .run();

  return json({ ok: true, name, phone, address: address || null });
}
