import {
  json,
  ownerSession,
  isTrustedPost,
  readJson,
  fail,
  verifyPassword,
  makePasswordRecord
} from "../../_shared/auth.js";

export async function onRequestPost({ request, env }) {
  const guard = await ownerSession(request, env);
  if (guard.error) return guard.error;
  if (!isTrustedPost(request)) return fail("طلب غير صالح.", 400);
  const body = await readJson(request);
  if (!body) return fail("طلب غير صالح.", 400);

  const current = typeof body.current === "string" ? body.current : "";
  const next = typeof body.next === "string" ? body.next : "";
  if (next.length < 8) return fail("كلمة السر الجديدة لازم 8 حروف على الأقل.", 400);
  if (next.length > 200) return fail("كلمة السر طويلة أوي.", 400);

  const user = await env.DB.prepare("SELECT password_hash, password_salt, password_iterations FROM users WHERE id = ?")
    .bind(guard.session.user.id)
    .first();
  if (!user) return fail("الحساب مش موجود.", 404);

  const ok = await verifyPassword(current, {
    hash: user.password_hash,
    salt: user.password_salt,
    iterations: user.password_iterations
  });
  if (!ok) return fail("كلمة السر الحالية مش صح.", 403);

  const record = await makePasswordRecord(next);
  await env.DB.prepare(
    "UPDATE users SET password_hash = ?, password_salt = ?, password_iterations = ? WHERE id = ?"
  )
    .bind(record.hash, record.salt, record.iterations, guard.session.user.id)
    .run();
  await env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND id != ?")
    .bind(guard.session.user.id, guard.session.sessionId)
    .run();

  return json({ ok: true });
}
