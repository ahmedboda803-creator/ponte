import { json } from "../_shared/auth.js";

export const DEFAULTS = {
  menu_is_real: "0",
  orders_enabled: "0",
  whatsapp: "201098421598",
  areas_json: "",
  auto_close: "0",
  hours: "",
  address: "",
  maps_url: "",
  points_rate: "1",
  manual_open_at: ""
};

export async function readSettings(env) {
  const rows = await env.DB.prepare("SELECT key, value FROM settings").all();
  const settings = Object.assign({}, DEFAULTS);
  (rows.results || []).forEach((row) => {
    if (row && row.key) settings[row.key] = row.value;
  });
  return settings;
}

// وقت القاهرة (السبت ٣ الفجر لحد الأحد ١٢ الضهر هو وقت القفل التلقائي).
export function cairoClock(now) {
  const date = now || new Date();
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Cairo",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(date);
  const map = {};
  parts.forEach((part) => { map[part.type] = part.value; });
  return { weekday: map.weekday || "", hour: Number(map.hour) || 0, minute: Number(map.minute) || 0 };
}

export function inClosedWindow(now) {
  const clock = cairoClock(now);
  if (clock.weekday === "Sat" && clock.hour >= 3) return true;
  if (clock.weekday === "Sun" && clock.hour < 12) return true;
  return false;
}

// القفل التلقائي بيمسك إلا لو صاحب المطعم فتح الطلبات بإيده جوه نفس الفترة.
export function autoClosed(settings, now) {
  if (settings.auto_close !== "1") return false;
  if (!inClosedWindow(now)) return false;
  const openedAt = Date.parse(settings.manual_open_at || "");
  if (!isFinite(openedAt)) return true;
  return Date.now() - openedAt > 33 * 60 * 60 * 1000;
}

export function orderState(settings, now) {
  const manual = settings.orders_enabled === "1";
  const auto = autoClosed(settings, now);
  return {
    enabled: manual && !auto,
    reason: auto ? "auto" : (manual ? "" : "manual")
  };
}

export function readAreas(settings) {
  let list = [];
  try {
    const parsed = JSON.parse(settings.areas_json || "[]");
    if (Array.isArray(parsed)) list = parsed;
  } catch (error) {
    list = [];
  }
  return list
    .filter((area) => area && typeof area.name === "string" && area.name.trim())
    .map((area) => {
      const fee = Number(area.fee);
      const lat = Number(area.lat);
      const lng = Number(area.lng);
      const radius = Number(area.radius_km);
      return {
        name: area.name.trim().slice(0, 40),
        fee: isFinite(fee) && fee >= 0 ? Math.round(fee) : null,
        lat: isFinite(lat) && lat ? lat : null,
        lng: isFinite(lng) && lng ? lng : null,
        radius_km: isFinite(radius) && radius > 0 ? radius : null
      };
    })
    .slice(0, 40);
}

export async function onRequestGet({ env }) {
  // قسم متظبط إنه يظهر في وقت معين (visible_from): أول ما الوقت ييجي بنكشفه مرة واحدة
  // وبعدها بيبقى قسم عادي زي باقي الأقسام.
  const nowIso = new Date().toISOString();
  await env.DB.prepare(
    "UPDATE categories SET hidden = 0, visible_from = NULL WHERE hidden = 1 AND visible_from IS NOT NULL AND visible_from <= ?"
  ).bind(nowIso).run();

  // الأربع استعلامات في رحلة واحدة للداتابيز بدل أربع رحلات (أسرع على الموبايل الضعيف).
  const [settingsRows, categoryRows, itemRows, offerRows] = await env.DB.batch([
    env.DB.prepare("SELECT key, value FROM settings"),
    env.DB.prepare("SELECT id, name, photo, photo2, hidden FROM categories ORDER BY position ASC, name ASC"),
    env.DB.prepare("SELECT id, category_id, name, description, price, available, photo FROM items WHERE hidden = 0 ORDER BY position ASC, created_at ASC"),
    env.DB.prepare("SELECT id, title, body, kind, price, old_price FROM offers WHERE active = 1 ORDER BY position ASC, created_at DESC")
  ]);

  const settings = Object.assign({}, DEFAULTS);
  ((settingsRows && settingsRows.results) || []).forEach((row) => {
    if (row && row.key) settings[row.key] = row.value;
  });

  const real = settings.menu_is_real === "1";
  const state = orderState(settings);

  const categories = (categoryRows.results || []).map((category) => ({
    id: category.id,
    name: category.name,
    photo: category.photo || null,
    photo2: category.photo2 || null,
    hidden: Number(category.hidden) ? 1 : 0,
    items: []
  }));
  const byId = {};
  categories.forEach((category) => { byId[category.id] = category; });
  (itemRows.results || []).forEach((item) => {
    const category = byId[item.category_id];
    if (!category) return;
    category.items.push({
      id: item.id,
      name: item.name,
      description: item.description || "",
      price: Number(item.price) || 0,
      available: Number(item.available) ? 1 : 0,
      photo: item.photo || null
    });
  });

  return json({
    real,
    orders_enabled: state.enabled,
    closed_reason: state.enabled ? "" : state.reason,
    whatsapp: settings.whatsapp || DEFAULTS.whatsapp,
    // رقم المطعم اللي بيتعرض في الهيدر. لو مش متظبط، بنعرض رقم الواتساب نفسه.
    phone: settings.phone || settings.whatsapp || DEFAULTS.whatsapp,
    areas: readAreas(settings).map((area) => ({
      name: area.name,
      fee: area.fee,
      lat: area.lat,
      lng: area.lng,
      radius_km: area.radius_km
    })),
    restaurant: {
      hours: settings.hours || "",
      address: settings.address || "",
      maps_url: settings.maps_url || ""
    },
    categories: categories.filter((category) => !category.hidden && (category.items.length > 0 || real)),
    offers: offerRows.results || []
  });
}
