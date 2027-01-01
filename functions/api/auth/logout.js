import { json, isTrustedPost, currentSession, clearedCookie, fail } from "../../_shared/auth.js";

export async function onRequestPost({ request, env }) {
  if (!isTrustedPost(request)) return fail("طلب غير صالح.", 400);
  const session = await currentSession(request, env);
  if (session) {
    await env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(session.sessionId).run();
  }
  return json({ ok: true }, 200, { "set-cookie": clearedCookie() });
}
