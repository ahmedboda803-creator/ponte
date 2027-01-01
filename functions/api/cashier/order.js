import { json, cashierSession, isTrustedPost, readJson, fail, text, randomId } from "../../_shared/auth.js";
import { readSettings, readAreas } from "../menu.js";

// طلب بيتعمل من الكاشير نفسه (عميل جاي للمطعم).
// الأسعار والرسوم بتتحسب هنا من قاعدة البيانات، مش من اللي بيبعته المتصفح.

const FULFILLMENT = ["delivery", "pickup", "dinein"];
// الكاشير بقى كاش بس. أي قيمة تانية بتتسجل كاش.
const PAYMENTS = ["cash"];

function isEgyptMobile(value) {
  let digits = String(value || "").replace(/[^0-9]/g, "");
  if (digits.indexOf("0020") === 0) digits = digits.slice(4);
  if (digits.indexOf("20") === 0 && digits.length === 12) digits = "0" + digits.slice(2);
  if (digits.length === 10 && digits.charAt(0) === "1") digits = "0" + digits;
  return /^01[0125][0-9]{8}$/.test(digits);
}

export async function onRequestPost({ request, env }) {
  const guard = await cashierSession(request, env);
  if (guard.error) return guard.error;
  if (!isTrustedPost(request)) return fail("طلب غير صالح.", 400);
  const body = await readJson(request);
  if (!body) return fail("طلب غير صالح.", 400);

  const incoming = Array.isArray(body.items) ? body.items.slice(0, 40) : [];
  if (!incoming.length) return fail("السلة فاضية.", 400);

  const wanted = [];
  for (const row of incoming) {
    const id = text(row && row.id, 60);
    const qty = Number(row && row.qty);
    if (!id || !isFinite(qty) || qty < 1 || qty > 50) return fail("بيانات السلة مش صح.", 400);
    wanted.push({ id, qty: Math.round(qty) });
  }

  const placeholders = wanted.map(() => "?").join(", ");
  const found = await env.DB.prepare(
    `SELECT id, name, price FROM items WHERE available = 1 AND id IN (${placeholders})`
  )
    .bind(...wanted.map((row) => row.id))
    .all();
  const byId = {};
  (found.results || []).forEach((item) => { byId[item.id] = item; });

  const lines = [];
  let total = 0;
  for (const row of wanted) {
    const item = byId[row.id];
    if (!item) continue;
    const price = Number(item.price) || 0;
    lines.push({ id: item.id, name: item.name, price, qty: row.qty });
    total += price * row.qty;
  }
  if (!lines.length) return fail("مفيش أصناف متاحة في السلة.", 400);

  const settings = await readSettings(env);
  const requested = text(body.fulfillment, 20);
  const fulfillment = FULFILLMENT.indexOf(requested) >= 0 ? requested : "pickup";

  // رسوم التوصيل من قايمة المناطق اللي في الإعدادات، زي تطبيق العميل بالظبط.
  let area = "";
  let fee = 0;
  if (fulfillment === "delivery") {
    area = text(body.area, 40);
    const areas = readAreas(settings);
    const match = areas.filter((row) => row.name === area)[0];
    if (!area && areas.length) return fail("اختار منطقة التوصيل.", 400);
    if (match && match.fee !== null) fee = match.fee;
  }

  const payment = PAYMENTS.indexOf(text(body.payment, 20)) >= 0 ? text(body.payment, 20) : "cash";
  const name = text(body.name, 60);
  const phone = text(body.phone, 30);
  if (fulfillment === "delivery") {
    if (!name) return fail("اسم العميل مطلوب للتوصيل.", 400);
    if (!isEgyptMobile(phone)) return fail("رقم الموبايل مش صح. اكتب رقم مصري زي 01012345678.", 400);
  }
  const address = fulfillment === "delivery" ? text(body.address, 200) : "";
  const note = text(body.note, 300);

  total += fee;
  const id = randomId("ord");
  const now = new Date().toISOString();

  await env.DB.prepare(
    "INSERT INTO orders (id, user_id, customer_name, customer_phone, address, items_json, note, total, status, created_at, fulfillment, payment, area, delivery_fee, source) "
      + "VALUES (?, NULL, ?, ?, ?, ?, ?, ?, 'new', ?, ?, ?, ?, ?, 'cashier')"
  )
    .bind(
      id,
      name || null,
      phone || null,
      address || null,
      JSON.stringify(lines),
      note,
      total,
      now,
      fulfillment,
      payment,
      area || null,
      fee
    )
    .run();

  await env.DB.prepare("INSERT INTO order_events (id, order_id, status, at) VALUES (?, ?, 'new', ?)")
    .bind(randomId("evt"), id, now)
    .run();

  return json({
    ok: true,
    order: {
      id,
      items: lines,
      note,
      total,
      status: "new",
      fulfillment,
      created_at: now,
      customer_name: name,
      customer_phone: phone,
      address,
      payment,
      area,
      delivery_fee: fee,
      deleted_at: null,
      deleted_by: null,
      source: "cashier"
    }
  });
}
