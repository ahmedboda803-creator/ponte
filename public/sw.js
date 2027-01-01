/* بونتي - خدمة العمل بدون نت.
   الصفحات والسكربتات: من الشبكة الأول وبعدين الكاش (عشان التحديثات توصل).
   الصور والخطوط: من الكاش الأول. الـAPI مش بيتخزن خالص. */
const CACHE = "bonte-v13";
const SHELL = [
  "/",
  "/main.css",
  "/app.css",
  "/storefront.js",
  "/swipe.js",
  "/manifest.json",
  "/install",
  "/control",
  "/offline",
  "/icon-192.png",
  "/icon-512.png",
  "/assets/LT6HM2BD.webp"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

function isAsset(url) {
  return /\.(png|jpg|jpeg|webp|gif|svg|woff2?|otf|ttf|ico)$/i.test(url.pathname);
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (isAsset(url)) {
    event.respondWith(
      caches.match(request).then((cached) => cached || fetch(request).then((response) => {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(request, copy));
        return response;
      }))
    );
    return;
  }

  event.respondWith(
    fetch(request)
      .then((response) => {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(request, copy));
        return response;
      })
      .catch(() => caches.match(request).then((cached) => cached || caches.match("/offline")))
  );
});

/* إشعار طلب جديد على موبايل صاحب المطعم */
self.addEventListener("push", (event) => {
  let title = "طلب جديد على بونتي";
  let body = "افتح لوحة المطعم تشوف الطلب.";
  try {
    if (event.data) {
      const payload = event.data.json();
      if (payload && payload.title) title = payload.title;
      if (payload && payload.body) body = payload.body;
    }
  } catch (error) { /* إشعار من غير نص */ }
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: "bonde-orders",
      renotify: true,
      data: { url: "/admin" }
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (client.url.indexOf("/admin") >= 0 && "focus" in client) return client.focus();
      }
      return clients.openWindow("/admin");
    })
  );
});
