import { json, currentSession, isTrustedPost, readJson, fail, text, randomId, clientKey, tooManyAttempts, noteAttempt } from "../_shared/auth.js";
import { readSettings, orderState, readAreas } from "./menu.js";
import { sendPush } from "../_shared/push.js";

export const STATUSES = ["new", "preparing", "ready", "on_the_way", "done"];

function isEgyptMobile(value) {
  let digits = String(value || "").replace(/[^0-9]/g, "");
  if (digits.indexOf("0020") === 0) digits = digits.slice(4);
  if (digits.indexOf("20") === 0 && digits.length === 12) digits = "0" + digits.slice(2);
  if (digits.length === 10 && digits.charAt(0) === "1") digits = "0" + digits;
  return /^01[0125][0-9]{8}$/.test(digits);
}
export const FULFILLMENT = ["delivery", "pickup", "dinein"];

function shapeOrder(row, events) {
  let items = [];
  try { items = JSON.parse(row.items_json); } catch (error) { items = []; }
  return {
    id: row.id,
    items,
    note: row.note || "",
    total: Number(row.total) || 0,
    status: row.status,
    fulfillment: row.fulfillment || "delivery",
    created_at: row.created_at,
    customer_name: row.customer_name || "",
    customer_phone: row.customer_phone || "",
    address: row.address || "",
    history: (events || []).map((event) => ({ status: event.status, at: event.at }))
  };
}

export async function onRequestGet({ request, env }) {
  const session = await currentSession(request, env);
  if (!session) return fail("محتاج تسجل الدخول الأول.", 401);
  const rows = await env.DB.prepare(
    "SELECT id, items_json, note, total, status, fulfillment, created_at, customer_name, customer_phone, address "
      + "FROM orders WHERE user_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 30"
  )
    .bind(session.user.id)
    .all();
  const orders = rows.results || [];
  const events = {};
  if (orders.length) {
    const placeholders = orders.map(() => "?").join(", ");
    const eventRows = await env.DB.prepare(
      `SELECT order_id, status, at FROM order_events WHERE order_id IN (${placeholders}) ORDER BY at ASC`
    )
      .bind(...orders.map((row) => row.id))
      .all();
    (eventRows.results || []).forEach((event) => {
      (events[event.order_id] = events[event.order_id] || []).push(event);
    });
  }
  return json({ orders: orders.map((row) => shapeOrder(row, events[row.id])) });
}

export async function onRequestPost({ request, env, waitUntil }) {
  if (!isTrustedPost(request)) return fail("طلب غير صالح.", 400);
  const session = await currentSession(request, env);
  const body = await readJson(request);
  if (!body) return fail("طلب غير صالح.", 400);

  const settings = await readSettings(env);
  const state = orderState(settings);
  if (!state.enabled) {
    return fail(state.reason === "auto" ? "الطلبات مقفولة دلوقتي. المطعم بيفتح تاني يوم الأحد ١٢ الضهر." : "الطلب مقفول دلوقتي.", 403);
  }

  const ip = clientKey(request);
  const limitKey = `order:ip:${ip}`;
  if (await tooManyAttempts(env, limitKey, 20, 3600)) {
    return fail("طلبات كتير من نفس المكان. جرب بعد شوية.", 429);
  }
  // حد لكل حساب كمان: الحساب المسجل مش بيلف على حد الـ IP.
  const accountKey = session ? `order:user:${session.user.id}` : "";
  if (accountKey && (await tooManyAttempts(env, accountKey, 10, 3600))) {
    return fail("طلبات كتير من حسابك. جرب بعد شوية.", 429);
  }

  const incoming = Array.isArray(body.items) ? body.items.slice(0, 30) : [];
  if (!incoming.length) return fail("السلة فاضية.", 400);

  const wanted = [];
  for (const row of incoming) {
    const id = text(row && row.id, 60);
    const qty = Number(row && row.qty);
    if (!id || !isFinite(qty) || qty < 1 || qty > 20) return fail("بيانات السلة مش صح.", 400);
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

  const requested = text(body.fulfillment, 20);
  const fulfillment = FULFILLMENT.indexOf(requested) >= 0 ? requested : "delivery";

  // رسوم التوصيل بتتحسب هنا من قايمة المناطق اللي صاحب المطعم كتبها،
  // مش من اللي بيبعته المتصفح.
  let area = "";
  let fee = 0;
  let feePending = false;
  if (fulfillment === "delivery") {
    area = text(body.area, 40);
    const areas = readAreas(settings);
    const match = areas.filter((row) => row.name === area)[0];
    if (match && match.fee !== null) {
      fee = match.fee;
    } else if (areas.length) {
      feePending = true;
    }
    if (!area && areas.length) return fail("اختار منطقة التوصيل الأول.", 400);
  }

  // الدفع عند الاستلام بس
  const payment = "cash";

  const typedName = text(body.name, 60);
  const typedPhone = text(body.phone, 30);
  const name = typedName || (session ? session.user.name : "");
  const phone = typedPhone || (session ? session.user.phone : "");
  if (fulfillment === "delivery" && !isEgyptMobile(phone)) {
    return fail("رقم الموبايل مش صح. اكتب رقم مصري زي 01012345678.", 400);
  }
  const address = fulfillment === "delivery"
    ? (session ? (text(body.address, 200) || session.user.address || "") : text(body.address, 200))
    : "";

  total += fee;
  const id = randomId("ord");
  const now = new Date().toISOString();
  await env.DB.prepare(
    "INSERT INTO orders (id, user_id, customer_name, customer_phone, address, items_json, note, total, status, created_at, fulfillment, payment, area, delivery_fee) "
      + "VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?, ?, ?, ?)"
  )
    .bind(
      id,
      session ? session.user.id : null,
      name || null,
      phone || null,
      address || null,
      JSON.stringify(lines),
      text(body.note, 300),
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

  await noteAttempt(env, limitKey);
  if (accountKey) await noteAttempt(env, accountKey);

  // تنبيه على موبايل صاحب المطعم، من غير ما نأخر رد الطلب للعميل.
  try {
    const task = sendPush(env, { ttl: 3600 }).catch(() => {});
    if (typeof waitUntil === "function") waitUntil(task);
  } catch (error) { /* التنبيه مش هيوقف الطلب */ }

  return json({ ok: true, id, total, lines, fulfillment, status: "new", fee, area, fee_pending: feePending, payment });
}
