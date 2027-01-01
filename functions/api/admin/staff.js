import { json, ownerSession, isTrustedPost, readJson, fail, text, randomId, makePasswordRecord } from "../../_shared/auth.js";
import { normalizePhone } from "../auth/login.js";

// حسابات الكاشير: صاحب المطعم بس هو اللي بيعملها أو بيقفلها.
// الكاشير بيدخل شاشة الكاشير (الطلبات، الطباعة، المرتجع) ومش بيوصل للوحة المطعم.
// الحساب ده عمره ما بيلمس حساب صاحب المطعم: الدور بيتحدد هنا 'cashier' بس.

export async function onRequestGet({ request, env }) {
  const guard = await ownerSession(request, env);
  if (guard.error) return guard.error;

  const rows = await env.DB.prepare(
    "SELECT id, name, phone, role, disabled, created_at FROM users WHERE role = 'cashier' ORDER BY created_at DESC LIMIT 50"
  ).all();

  return json({
    staff: (rows.results || []).map((row) => ({
      id: row.id,
      name: row.name || "",
      phone: row.phone || "",
      disabled: !!row.disabled,
      created_at: row.created_at
    }))
  });
}

export async function onRequestPost({ request, env }) {
  const guard = await ownerSession(request, env);
  if (guard.error) return guard.error;
  if (!isTrustedPost(request)) return fail("طلب غير صالح.", 400);
  const body = await readJson(request);
  if (!body) return fail("طلب غير صالح.", 400);

  const action = text(body.action, 20);

  if (action === "create") {
    const name = text(body.name, 60);
    const phone = normalizePhone(text(body.phone, 30));
    const password = typeof body.password === "string" ? body.password : "";

    if (name.length < 2) return fail("اكتب اسم الكاشير.", 400);
    if (!/^201[0125][0-9]{8}$/.test(phone)) return fail("رقم الموبايل مش صح. اكتب رقم مصري زي 01012345678.", 400);
    if (password.length < 8) return fail("كلمة السر لازم 8 حروف على الأقل.", 400);
    if (password.length > 200) return fail("كلمة السر طويلة أوي.", 400);

    const existing = await env.DB.prepare("SELECT id FROM users WHERE phone = ?").bind(phone).first();
    if (existing) return fail("الرقم ده متسجل قبل كده.", 409);

    const record = await makePasswordRecord(password);
    const id = randomId("usr");
    const now = new Date().toISOString();
    await env.DB.prepare(
      "INSERT INTO users (id, role, name, phone, email, address, password_hash, password_salt, password_iterations, created_at, disabled) "
        + "VALUES (?, 'cashier', ?, ?, NULL, NULL, ?, ?, ?, ?, 0)"
    )
      .bind(id, name, phone, record.hash, record.salt, record.iterations, now)
      .run();

    return json({ ok: true, staff: { id, name, phone, disabled: false, created_at: now } });
  }

  if (action === "disable" || action === "enable") {
    const id = text(body.id, 60);
    const row = await env.DB.prepare("SELECT id, role FROM users WHERE id = ?").bind(id).first();
    if (!row || row.role !== "cashier") return fail("الحساب مش موجود.", 404);
    const disabled = action === "disable" ? 1 : 0;
    await env.DB.prepare("UPDATE users SET disabled = ? WHERE id = ?").bind(disabled, id).run();
    // القفل بيقفل جلساته المفتوحة كمان.
    if (disabled) await env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id).run();
    return json({ ok: true, id, disabled: !!disabled });
  }

  if (action === "password") {
    const id = text(body.id, 60);
    const password = typeof body.password === "string" ? body.password : "";
    if (password.length < 8) return fail("كلمة السر لازم 8 حروف على الأقل.", 400);
    if (password.length > 200) return fail("كلمة السر طويلة أوي.", 400);
    const row = await env.DB.prepare("SELECT id, role FROM users WHERE id = ?").bind(id).first();
    if (!row || row.role !== "cashier") return fail("الحساب مش موجود.", 404);
    const record = await makePasswordRecord(password);
    await env.DB.prepare("UPDATE users SET password_hash = ?, password_salt = ?, password_iterations = ? WHERE id = ?")
      .bind(record.hash, record.salt, record.iterations, id)
      .run();
    await env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id).run();
    return json({ ok: true, id });
  }

  return fail("طلب غير معروف.", 400);
}
