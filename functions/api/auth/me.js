import { json, currentSession } from "../../_shared/auth.js";

export async function onRequestGet({ request, env }) {
  const session = await currentSession(request, env);
  if (!session) return json({ role: null });
  return json({
    role: session.user.role,
    name: session.user.name,
    phone: session.user.phone || null,
    email: session.user.email || null,
    address: session.user.address || null
  });
}
