import { json, isTrustedPost, readJson, fail, text, randomId, clientKey, tooManyAttempts, noteAttempt } from "../_shared/auth.js";

// الـGET على المسار ده مش موجود: بنرد JSON واضح بدل ما الصفحة نفسها ترجع HTML.
export async function onRequestGet() {
  return json({ error: "استخدم POST لإرسال الشكوى." }, 405);
}

export async function onRequestPost({ request, env }) {
  if (!isTrustedPost(request)) return fail("طلب غير صالح.", 400);
  const body = await readJson(request);
  if (!body) return fail("طلب غير صالح.", 400);

  const name = text(body.name, 60);
  const phone = text(body.phone, 30).replace(/[^0-9+]/g, "");
  const orderRef = text(body.order_id, 60);
  const message = text(body.message, 800);

  if (message.length < 5) return fail("اكتب شكوتك أو ملاحظتك.", 400);
  if (!name && !phone) return fail("اكتب اسمك أو رقمك عشان نقدر نرد عليك.", 400);

  const ip = clientKey(request);
  const limitKey = `complaint:ip:${ip}`;
  if (await tooManyAttempts(env, limitKey, 5, 3600)) {
    return fail("شكاوى كتير من نفس المكان. جرب بعد شوية.", 429);
  }

  await env.DB.prepare(
    "INSERT INTO complaints (id, name, phone, order_id, message, status, created_at) VALUES (?, ?, ?, ?, ?, 'new', ?)"
  )
    .bind(randomId("cmp"), name || null, phone || null, orderRef || null, message, new Date().toISOString())
    .run();

  await noteAttempt(env, limitKey);
  return json({ ok: true });
}
