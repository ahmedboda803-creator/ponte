import {
  fail,
  json,
  isTrustedPost,
  readJson,
  text,
  makePasswordRecord,
  createSession,
  sessionCookie,
  clientKey,
  tooManyAttempts,
  noteAttempt,
  randomId
} from "../../_shared/auth.js";
import { normalizePhone } from "./login.js";

export async function onRequestPost({ request, env }) {
  if (!isTrustedPost(request)) return fail("طلب غير صالح.", 400);
  const body = await readJson(request);
  if (!body) return fail("طلب غير صالح.", 400);

  const name = text(body.name, 60);
  const phone = normalizePhone(text(body.phone, 30));
  const password = typeof body.password === "string" ? body.password : "";
  const address = text(body.address, 200);

  if (name.length < 2) return fail("اكتب اسمك.", 400);
  if (phone.length < 10 || phone.length > 15) return fail("رقم الموبايل مش صح.", 400);
  if (password.length < 8) return fail("كلمة السر لازم 8 حروف على الأقل.", 400);
  if (password.length > 200) return fail("كلمة السر طويلة أوي.", 400);

  const ip = clientKey(request);
  const limitKey = `signup:ip:${ip}`;
  if (await tooManyAttempts(env, limitKey, 8, 3600)) {
    return fail("حسابات كتير من نفس المكان. جرب بعد شوية.", 429);
  }

  const existing = await env.DB.prepare("SELECT id FROM users WHERE phone = ?").bind(phone).first();
  if (existing) return fail("الرقم ده متسجل قبل كده. جرب تسجل الدخول.", 409);

  const record = await makePasswordRecord(password);
  const id = randomId("usr");
  const now = new Date().toISOString();
  await env.DB.prepare(
    "INSERT INTO users (id, role, name, phone, email, address, password_hash, password_salt, password_iterations, created_at, disabled) "
      + "VALUES (?, 'customer', ?, ?, NULL, ?, ?, ?, ?, ?, 0)"
  )
    .bind(id, name, phone, address || null, record.hash, record.salt, record.iterations, now)
    .run();

  await noteAttempt(env, limitKey);
  const token = await createSession(env, id, request);
  return json(
    { role: "customer", name, phone, address: address || null },
    200,
    { "set-cookie": sessionCookie(token) }
  );
}
