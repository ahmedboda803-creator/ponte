import { json, ownerSession } from "../../_shared/auth.js";
import { readSettings, readAreas, orderState } from "../menu.js";

export async function onRequestGet({ request, env }) {
  const guard = await ownerSession(request, env);
  if (guard.error) return guard.error;

  const settings = await readSettings(env);
  const categoryRows = await env.DB.prepare(
    "SELECT id, name, photo, photo2, hidden FROM categories ORDER BY position ASC, name ASC"
  ).all();
  const itemRows = await env.DB.prepare(
    "SELECT id, category_id, name, description, price, available FROM items ORDER BY position ASC, created_at ASC"
  ).all();
  const offerRows = await env.DB.prepare(
    "SELECT id, title, body, kind, price, old_price, active FROM offers ORDER BY position ASC, created_at DESC"
  ).all();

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
      category_id: item.category_id,
      name: item.name,
      description: item.description || "",
      price: Number(item.price) || 0,
      available: Number(item.available) ? 1 : 0
    });
  });

  const state = orderState(settings);
  return json({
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
    },
    categories,
    offers: offerRows.results || []
  });
}
