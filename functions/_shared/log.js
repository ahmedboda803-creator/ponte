// تسجيل الأخطاء في قاعدة البيانات.
// الفكرة: أي خطأ غير متوقع في السيرفر يتسجل بدل ما يضيع، ويبقى ليه أثر نرجع له.
// ملاحظة: مش بنبعت إشعار موبايل هنا عشان إشعار الطلبات بيقول "طلب جديد" —
// إشعار كاذب أسوأ من مفيش إشعار.

const CREATE_SQL = "CREATE TABLE IF NOT EXISTS error_log ("
  + "id TEXT PRIMARY KEY, at INTEGER NOT NULL, where_path TEXT, method TEXT, "
  + "message TEXT, stack TEXT, ip TEXT, ua TEXT)";

export async function logError(env, request, error, wherePath) {
  try {
    if (!env || !env.DB) return;
    const message = String((error && (error.message || error)) || "unknown").slice(0, 500);
    const stack = String((error && error.stack) || "").slice(0, 2000);
    const url = request ? new URL(request.url) : null;
    const path = String(wherePath || (url ? url.pathname : "")).slice(0, 200);
    const method = request ? String(request.method || "").slice(0, 10) : "";
    const ip = (request && request.headers.get("cf-connecting-ip")) || "";
    const ua = ((request && request.headers.get("user-agent")) || "").slice(0, 200);
    const now = Date.now();
    const id = "err_" + now.toString(36) + Math.random().toString(36).slice(2, 8);

    const insert = () => env.DB.prepare(
      "INSERT INTO error_log (id, at, where_path, method, message, stack, ip, ua) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    ).bind(id, now, path, method, message, stack, ip, ua).run();

    try {
      await insert();
    } catch (insertError) {
      await env.DB.prepare(CREATE_SQL).run();
      await insert();
    }

  } catch (error) {
    // التسجيل نفسه ما ينفعش يوقف الطلب.
  }
}

export async function countErrors(env, sinceMs) {
  const row = await env.DB.prepare("SELECT COUNT(*) AS c FROM error_log WHERE at > ?")
    .bind(Number(sinceMs) || 0)
    .first();
  return row ? Number(row.c) : 0;
}
