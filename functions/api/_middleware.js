// حاجز واحد على كل مسارات /api: أي خطأ غير متوقع بيتسجل، والعميل بياخد رسالة عامة
// من غير أي تفاصيل داخلية (اسم الجدول، نص الخطأ، مسار الملف). الفشل هنا "مقفول".
import { logError } from "../_shared/log.js";

export async function onRequest(context) {
  try {
    return await context.next();
  } catch (error) {
    const path = new URL(context.request.url).pathname;
    await logError(context.env, context.request, error, path);
    return new Response(
      JSON.stringify({ error: "حصلت مشكلة مؤقتة عندنا. جرب تاني بعد شوية." }),
      {
        status: 500,
        headers: {
          "content-type": "application/json; charset=utf-8",
          "cache-control": "no-store",
          "x-content-type-options": "nosniff"
        }
      }
    );
  }
}
