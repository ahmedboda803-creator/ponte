import { json, ownerSession } from "../../_shared/auth.js";

function csvCell(value) {
  let text = value === null || value === undefined ? "" : String(value);
  // منع حقن صيغ Excel: أي خلية تبدأ بـ = أو + أو - أو @ أو تاب/سطر جديد
  // بتتحط قبلها علامة اقتباس عشان تفضل نص عادي في الشيت.
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
  if (/[",\n\r]/.test(text)) return '"' + text.replace(/"/g, '""') + '"';
  return text;
}

function csv(rows) {
  return "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}

export async function onRequestGet({ request, env }) {
  const guard = await ownerSession(request, env);
  if (guard.error) return guard.error;

  const url = new URL(request.url);
  const raw = url.searchParams.get("kind");
  const kind = raw === "menu" ? "menu" : raw === "refunds" ? "refunds" : "orders";
  const stamp = new Date().toISOString().slice(0, 10);

  if (kind === "menu") {
    const rows = await env.DB.prepare(
      "SELECT c.name AS category, i.name AS name, i.description AS description, i.price AS price, i.available AS available "
        + "FROM items i LEFT JOIN categories c ON c.id = i.category_id ORDER BY c.position ASC, i.position ASC"
    ).all();
    const lines = [["القسم", "الصنف", "الوصف", "السعر", "متاح"]];
    (rows.results || []).forEach((row) => {
      lines.push([row.category || "", row.name, row.description || "", row.price, Number(row.available) ? "نعم" : "لا"]);
    });
    return new Response(csv(lines), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="bonte-menu-${stamp}.csv"`,
        "cache-control": "no-store"
      }
    });
  }

  if (kind === "refunds") {
    let rows = [];
    try {
      const found = await env.DB.prepare(
        "SELECT id, created_at, order_id, amount, reason, created_by FROM refunds ORDER BY created_at DESC LIMIT 5000"
      ).all();
      rows = found.results || [];
    } catch (error) {
      rows = [];
    }
    const lines = [["رقم المرتجع", "التاريخ", "رقم الطلب", "المبلغ", "السبب", "اللي سجّله"]];
    rows.forEach((row) => {
      lines.push([
        String(row.id),
        row.created_at,
        row.order_id ? String(row.order_id).slice(-6).toUpperCase() : "بدون طلب",
        Number(row.amount) || 0,
        row.reason || "",
        row.created_by || ""
      ]);
    });
    return new Response(csv(lines), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="bonte-refunds-${stamp}.csv"`,
        "cache-control": "no-store"
      }
    });
  }

  const rows = await env.DB.prepare(
    "SELECT id, created_at, status, fulfillment, customer_name, customer_phone, address, note, total, items_json "
      + "FROM orders WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 5000"
  ).all();

  // مرتجع كل طلب، عشان الصف يبان إجمالي ومرتجع وصافي.
  const refundedByOrder = {};
  try {
    const found = await env.DB.prepare(
      "SELECT order_id, COALESCE(SUM(amount), 0) AS amount FROM refunds WHERE order_id IS NOT NULL GROUP BY order_id"
    ).all();
    (found.results || []).forEach((row) => {
      refundedByOrder[row.order_id] = Number(row.amount) || 0;
    });
  } catch (error) {
    // الجدول لسه ما اتعملش: التصدير بيكمل من غير عمود المرتجع.
  }

  const statuses = { pending: "طلب مبدئي", new: "جديد", preparing: "بيتجهز", ready: "جاهز", on_the_way: "في الطريق", done: "تم" };
  const types = { delivery: "توصيل", pickup: "استلام", dinein: "في المطعم" };
  const lines = [["رقم الطلب", "التاريخ", "الحالة", "نوع الطلب", "العميل", "الموبايل", "العنوان", "الأصناف", "الملاحظة", "الإجمالي", "مرتجع", "الصافي"]];
  (rows.results || []).forEach((row) => {
    let items = [];
    try { items = JSON.parse(row.items_json); } catch (error) { items = []; }
    const summary = items.map((line) => `${line.qty}× ${line.name}`).join(" | ");
    const total = Number(row.total) || 0;
    const refunded = Number(refundedByOrder[row.id]) || 0;
    lines.push([
      String(row.id).slice(-6).toUpperCase(),
      row.created_at,
      statuses[row.status] || row.status,
      types[row.fulfillment] || row.fulfillment,
      row.customer_name || "",
      row.customer_phone || "",
      row.address || "",
      summary,
      row.note || "",
      total,
      refunded,
      total - refunded
    ]);
  });

  return new Response(csv(lines), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="bonte-orders-${stamp}.csv"`,
      "cache-control": "no-store"
    }
  });
}
