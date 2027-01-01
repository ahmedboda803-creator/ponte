import { json, ownerSession, isTrustedPost, readJson, fail, text } from "../../_shared/auth.js";
import { readSettings, readAreas, orderState } from "../menu.js";

const FLAGS = ["menu_is_real", "orders_enabled", "auto_close"];
const PHONES = ["whatsapp", "phone"];
const TEXTS = { hours: 60, address: 200, maps_url: 300 };

function cleanAreas(value) {
  let list = [];
  if (typeof value === "string") {
    try { list = JSON.parse(value); } catch (error) { list = []; }
  } else if (Array.isArray(value)) {
    list = value;
  }
  if (!Array.isArray(list)) return null;
  const out = [];
  for (const row of list.slice(0, 40)) {
    if (!row || typeof row.name !== "string") continue;
    const name = row.name.trim().slice(0, 40);
    if (!name) continue;
    const fee = Number(row.fee);
    const lat = Number(row.lat);
    const lng = Number(row.lng);
    const radius = Number(row.radius_km);
    out.push({
      name,
      fee: isFinite(fee) && fee >= 0 ? Math.round(fee) : null,
      lat: isFinite(lat) && lat ? Number(lat.toFixed(6)) : null,
      lng: isFinite(lng) && lng ? Number(lng.toFixed(6)) : null,
      radius_km: isFinite(radius) && radius > 0 ? Number(radius.toFixed(2)) : null
    });
  }
  return out;
}

export async function onRequestPost({ request, env }) {
  const guard = await ownerSession(request, env);
  if (guard.error) return guard.error;
  if (!isTrustedPost(request)) return fail("طلب غير صالح.", 400);
  const body = await readJson(request);
  if (!body) return fail("طلب غير صالح.", 400);

  const updates = [];
  for (const key of FLAGS) {
    if (!(key in body)) continue;
    updates.push([key, body[key] ? "1" : "0"]);
    if (key === "orders_enabled") {
      updates.push(["manual_open_at", body[key] ? new Date().toISOString() : ""]);
    }
  }
  for (const key of PHONES) {
    if (!(key in body)) continue;
    const digits = text(String(body[key] || ""), 20).replace(/[^0-9]/g, "");
    if (digits && (digits.length < 8 || digits.length > 15)) {
      return fail("رقم الواتساب مش صح.", 400);
    }
    updates.push([key, digits]);
  }
  for (const key of Object.keys(TEXTS)) {
    if (!(key in body)) continue;
    updates.push([key, text(String(body[key] || ""), TEXTS[key])]);
  }
  if ("points_rate" in body) {
    const rate = Number(body.points_rate);
    if (!isFinite(rate) || rate < 0 || rate > 100 || Math.round(rate) !== rate) {
      return fail("عدد النقاط لازم يكون رقم صحيح من ٠ لـ100.", 400);
    }
    updates.push(["points_rate", String(rate)]);
  }
  if ("areas_json" in body) {
    const areas = cleanAreas(body.areas_json);
    if (!areas) return fail("قايمة المناطق مش صح.", 400);
    updates.push(["areas_json", JSON.stringify(areas)]);
  }
  if (!updates.length) return fail("مفيش حاجة تتعدل.", 400);

  const statements = updates.map(([key, value]) =>
    env.DB.prepare(
      "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).bind(key, value)
  );
  await env.DB.batch(statements);

  const settings = await readSettings(env);
  const state = orderState(settings);
  return json({
    ok: true,
    settings: {
      menu_is_real: settings.menu_is_real === "1",
      orders_enabled: settings.orders_enabled === "1",
      orders_live: state.enabled,
      closed_reason: state.enabled ? "" : state.reason,
      auto_close: settings.auto_close === "1",
      whatsapp: settings.whatsapp || "",
      hours: settings.hours || "",
      address: settings.address || "",
      maps_url: settings.maps_url || "",
      points_rate: Number(settings.points_rate) || 0,
      areas: readAreas(settings)
    }
  });
}
