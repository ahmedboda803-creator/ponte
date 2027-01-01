/* كاشير بونتي: شاشة مستقلة بتسأل السيرفر كل 4 ثواني، بتطبع الطلبات الجديدة لوحدها،
   وبتفضل شغالة بعد أي refresh أو قطع اتصال. */
(function () {
  "use strict";

  var POLL_MS = 4000;
  var KEY_SETTINGS = "bonte.cashier.settings";
  var KEY_PRINTED = "bonte.cashier.printed";
  var KEY_SEEN = "bonte.cashier.seen";
  var KEY_SHIFT = "bonte.cashier.shiftStart";

  var STATUS_LABEL = {
    pending: "مبدئي",
    new: "جديد",
    preparing: "بيتجهز",
    ready: "جاهز",
    on_the_way: "في الطريق",
    done: "تم"
  };
  var TYPE_LABEL = { delivery: "توصيل", pickup: "استلام", dinein: "في المطعم" };
  var PAY_LABEL = { cash: "كاش", vodafone_cash: "فودافون كاش", vodafone: "فودافون كاش", visa: "فيزا" };

  var state = {
    settings: { paper: "80", autoPrint: true, sound: true, printMode: "", printMethod: "auto" },
    printMode: "auto",
    orders: [],
    printed: {},
    seen: {},
    menu: null,
    cart: [],
    newType: "pickup",
    newPay: "cash",
    newPaid: "",
    newArea: "",
    newCat: "",
    lastOrderId: null,
    shiftStart: null,
    refunds: [],
    refundMap: {},
    activeId: null,
    online: true,
    lastSync: null,
    timer: null,
    firstPoll: true,
    alertTimer: null,
    audio: null
  };

  function $(id) { return document.getElementById(id); }

  function el(tag, props, kids) {
    var node = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach(function (key) {
        if (key === "text") node.textContent = props[key];
        else if (key === "class") node.className = props[key];
        else if (key === "html") node.innerHTML = props[key];
        else if (key.slice(0, 2) === "on" && typeof props[key] === "function") {
          node.addEventListener(key.slice(2), props[key]);
        } else if (props[key] !== null && props[key] !== undefined) {
          node.setAttribute(key, props[key]);
        }
      });
    }
    (kids || []).forEach(function (kid) {
      if (!kid) return;
      node.appendChild(typeof kid === "string" ? document.createTextNode(kid) : kid);
    });
    return node;
  }

  function money(value) { return (Number(value) || 0) + " ج.م"; }

  function shortId(id) { return String(id || "").slice(-6).toUpperCase(); }

  function timeOf(iso) {
    try {
      return new Date(iso).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" });
    } catch (error) { return ""; }
  }

  function dateOf(iso) {
    try {
      return new Date(iso).toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric" });
    } catch (error) { return ""; }
  }

  function dayStartIso() {
    var now = new Date();
    var start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    return start.toISOString();
  }

  function loadSettings() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY_SETTINGS) || "{}");
      if (raw && typeof raw === "object") {
        state.settings.paper = raw.paper === "58" ? "58" : "80";
        state.settings.autoPrint = raw.autoPrint !== false;
        state.settings.sound = raw.sound !== false;
        state.settings.printMode = raw.printMode === "auto" || raw.printMode === "dialog" ? raw.printMode : "";
        state.settings.printMethod = raw.printMethod === "system" || raw.printMethod === "bridge" ? raw.printMethod : "auto";
      }
    } catch (error) { /* الافتراضي */ }
  }

  function saveSettings() {
    try { localStorage.setItem(KEY_SETTINGS, JSON.stringify(state.settings)); } catch (error) { /* ignore */ }
  }

  function loadPrinted() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY_PRINTED) || "{}");
      if (raw && typeof raw === "object") state.printed = raw;
    } catch (error) { state.printed = {}; }
  }

  function savePrinted() {
    try { localStorage.setItem(KEY_PRINTED, JSON.stringify(state.printed)); } catch (error) { /* ignore */ }
  }

  function loadSeen() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY_SEEN) || "{}");
      if (raw && typeof raw === "object") state.seen = raw;
    } catch (error) { state.seen = {}; }
  }

  function saveSeen() {
    try { localStorage.setItem(KEY_SEEN, JSON.stringify(state.seen)); } catch (error) { /* ignore */ }
  }

  /* اللابتوب (ماوس/كيوسك برنتينج) بيطبع لوحده. التابلت والآيباد مالهمش كيوسك برنتينج،
     فبيفتحوا نافذة الطباعة بضغطة. لينك ?print=kiosk أو ?print=dialog بيغصب الوضع. */
  function resolvePrintMode() {
    try {
      var q = new URLSearchParams(location.search).get("print");
      if (q === "kiosk") return "auto";
      if (q === "dialog") return "dialog";
    } catch (error) { /* ignore */ }
    if (state.settings.printMode === "auto" || state.settings.printMode === "dialog") {
      return state.settings.printMode;
    }
    var coarse = false;
    try {
      coarse = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
    } catch (error) { coarse = false; }
    return coarse ? "dialog" : "auto";
  }

  function loadShift() {
    try { state.shiftStart = localStorage.getItem(KEY_SHIFT) || null; } catch (error) { state.shiftStart = null; }
  }

  function saveShift(value) {
    state.shiftStart = value;
    try {
      if (value) localStorage.setItem(KEY_SHIFT, value);
      else localStorage.removeItem(KEY_SHIFT);
    } catch (error) { /* ignore */ }
  }

  function api(path, options) {
    var opts = options || {};
    var init = { method: opts.method || "GET", credentials: "same-origin", cache: "no-store" };
    if (opts.body) {
      init.method = "POST";
      init.headers = { "content-type": "application/json", "x-bonde": "1" };
      init.body = JSON.stringify(opts.body);
    }
    return fetch(path, init).then(function (response) {
      return response.text().then(function (text) {
        var data = null;
        try { data = text ? JSON.parse(text) : null; } catch (error) { data = null; }
        if (!response.ok) {
          var message = (data && data.error) || "حصلت مشكلة في الاتصال.";
          var err = new Error(message);
          err.status = response.status;
          throw err;
        }
        return data;
      });
    });
  }

  /* ---------- صوت ---------- */

  function unlockAudio() {
    if (state.audio) return;
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    try { state.audio = new Ctx(); } catch (error) { state.audio = null; }
  }

  function beep(times) {
    if (!state.settings.sound) return;
    unlockAudio();
    var ctx = state.audio;
    if (!ctx) return;
    if (ctx.state === "suspended") ctx.resume();
    var count = times || 3;
    for (var i = 0; i < count; i += 1) {
      var start = ctx.currentTime + i * 0.32;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(i % 2 ? 660 : 880, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.35, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.26);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.28);
    }
  }

  /* ---------- شاشة الدخول ---------- */

  function showLogin(message) {
    $("shell").hidden = true;
    $("login").hidden = false;
    var msg = $("login-msg");
    if (message) { msg.textContent = message; msg.hidden = false; }
    else msg.hidden = true;
    var field = $("login-id");
    if (field) field.focus();
  }

  function bindLogin() {
    var challenge = null;
    $("login-form").addEventListener("submit", function (event) {
      event.preventDefault();
      unlockAudio();
      var identifier = $("login-id").value.trim();
      var password = $("login-pass").value;
      var codeField = $("login-code");
      var code = codeField ? codeField.value.trim() : "";
      if (!identifier || !password) return;
      if (challenge && !code) {
        showLogin("اكتب كود التحقق من تطبيق Authenticator.");
        if (codeField) codeField.focus();
        return;
      }
      var btn = $("login-btn");
      btn.disabled = true;
      btn.textContent = "بندخل…";
      var payload = { identifier: identifier, password: password };
      if (challenge) { payload.challenge = challenge; payload.code = code; }
      api("/api/auth/login", { body: payload })
        .then(function (data) {
          if (data && data.totp_required) {
            challenge = data.challenge;
            var wrap = $("login-code-wrap");
            if (wrap) wrap.hidden = false;
            $("login-msg").hidden = true;
            if (codeField) { codeField.value = ""; codeField.focus(); }
            btn.disabled = false;
            btn.textContent = "تأكيد الكود";
            return;
          }
          if (!data || (data.role !== "owner" && data.role !== "admin" && data.role !== "cashier")) {
            throw new Error("الحساب ده مش حساب مطعم.");
          }
          challenge = null;
          $("login-pass").value = "";
          if (codeField) codeField.value = "";
          start();
        })
        .catch(function (error) {
          challenge = null;
          var wrap = $("login-code-wrap");
          if (wrap) wrap.hidden = true;
          showLogin(error.message || "الدخول مش ناجح.");
        })
        .then(function () {
          btn.disabled = false;
          if (!challenge) btn.textContent = "دخول";
        });
    });
  }

  /* ---------- التشغيل ---------- */

  function start() {
    $("login").hidden = true;
    $("shell").hidden = false;
    loadSettings();
    loadPrinted();
    loadSeen();
    loadShift();
    state.printMode = resolvePrintMode();
    paintSettingsButtons();
    if (!state.timer) {
      poll();
      state.timer = setInterval(poll, POLL_MS);
    }
  }

  function paintSettingsButtons() {
    $("btn-sound").textContent = state.settings.sound ? "الصوت: شغال" : "الصوت: مقفول";
    var pill = $("print-pill");
    if (pill) {
      var label = state.settings.printMethod === "bridge" ? "الطباعة: تطبيق وسيط"
        : (state.printMode === "dialog" ? "الطباعة: من النظام" : "الطباعة: تلقائي");
      pill.textContent = label;
      pill.title = state.settings.printMethod === "bridge"
        ? "الفاتورة بتتبعت ESC/POS لتطبيق وسيط زي RawBT"
        : (state.printMode === "dialog" ? "بتفتح نافذة طباعة أندرويد" : "الفاتورة بتطلع لوحدها بعد كل طلب");
    }
  }

  function poll() {
    var since = dayStartIso();
    api("/api/cashier/feed?since=" + encodeURIComponent(since))
      .then(function (data) {
        var wasOffline = !state.online;
        state.online = true;
        state.lastSync = new Date();
        var incoming = (data && data.orders) || [];
        handleIncoming(incoming);
        state.orders = incoming;
        state.refunds = (data && data.refunds) || [];
        buildRefundMap();
        state.firstPoll = false;
        render();
        if (wasOffline) beep(1);
      })
      .catch(function (error) {
        state.online = false;
        render();
        if (error && error.status === 401) {
          if (state.timer) { clearInterval(state.timer); state.timer = null; }
          showLogin("الجلسة انتهت. سجّل دخول تاني.");
        }
      });
  }

  function handleIncoming(orders) {
    var fresh = [];
    orders.forEach(function (order) {
      if (order.deleted_at) return;
      if (state.seen[order.id]) return;
      var age = Date.now() - new Date(order.created_at).getTime();
      // أول مرة الشاشة تفتح: الطلبات القديمة بتتعلّم كمطبوعة من غير ما تطبع تاني.
      if (state.firstPoll && age > 15 * 60 * 1000) {
        state.seen[order.id] = Date.now();
        state.printed[order.id] = Date.now();
        return;
      }
      if (order.status !== "new" && order.status !== "pending") {
        state.seen[order.id] = Date.now();
        state.printed[order.id] = Date.now();
        return;
      }
      fresh.push(order);
    });
    saveSeen();
    savePrinted();
    if (!fresh.length) return;
    fresh.sort(function (a, b) { return new Date(a.created_at) - new Date(b.created_at); });
    state.activeId = fresh[fresh.length - 1].id;
    fresh.forEach(function (order) {
      state.seen[order.id] = Date.now();
      // على اللابتوب بنطبع لوحدنا. على التابلت مفيش كيوسك برنتينج، فبنستنى ضغطة
      // على «اطبع الفاتورة» بدل ما نفتح نافذة الطباعة من غير ما حد يطلبها.
      if (state.settings.autoPrint && state.printMode === "auto" && state.settings.printMethod === "auto") {
        printOrder(order);
      }
    });
    saveSeen();
    savePrinted();
    showAlert(fresh[fresh.length - 1], fresh.length);
  }

  /* ---------- الرسم ---------- */

  function render() {
    $("offline").hidden = state.online;
    var pill = $("net-pill");
    pill.textContent = state.online ? "متصل" : "مقفول";
    pill.className = "cz-pill" + (state.online ? "" : " is-off");
    $("last-sync").textContent = state.lastSync
      ? "آخر تحديث " + state.lastSync.toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
      : "";
    renderCurrent();
    renderList();
    renderTotals();
  }

  function liveOrders() {
    return state.orders.filter(function (order) { return !order.deleted_at; });
  }

  // مرتجع كل طلب: بنجمع سطور المرتجعات اللي جاية مع الطلبات من السيرفر.
  function buildRefundMap() {
    var map = {};
    (state.refunds || []).forEach(function (refund) {
      if (!refund.order_id) return;
      map[refund.order_id] = (map[refund.order_id] || 0) + (Number(refund.amount) || 0);
    });
    state.refundMap = map;
  }

  function refundedFor(orderId) { return Number(state.refundMap[orderId]) || 0; }

  function findOrder(id) {
    var list = state.orders.filter(function (order) { return order.id === id; });
    return list.length ? list[0] : null;
  }

  function activeOrder() {
    var order = state.activeId ? findOrder(state.activeId) : null;
    if (order && !order.deleted_at) return order;
    var live = liveOrders();
    return live.length ? live[0] : null;
  }

  function renderCurrent() {
    var box = $("current");
    var order = activeOrder();
    if (!order) {
      box.innerHTML = "";
      box.appendChild(el("div", { class: "cz-empty" }, [
        el("div", { text: state.online ? "مفيش طلبات النهارده لسه" : "بنحاول نوصل بالسيرفر…" }),
        el("div", { class: "cz-muted", text: "أول ما ييجي طلب هيظهر هنا ويتطبع لوحده." })
      ]));
      return;
    }
    state.activeId = order.id;
    var nodes = [];
    nodes.push(el("div", { class: "cz-order-head" }, [
      el("span", { class: "cz-order-no", text: "#" + shortId(order.id) }),
      el("span", { class: "cz-order-time", text: timeOf(order.created_at) }),
      el("span", { class: "cz-tag" + (order.status === "new" || order.status === "pending" ? " is-new" : order.status === "done" ? " is-done" : " is-prep"), text: STATUS_LABEL[order.status] || order.status }),
      el("span", { class: "cz-tag", text: TYPE_LABEL[order.fulfillment] || order.fulfillment }),
      refundedFor(order.id) > 0 ? el("span", { class: "cz-tag is-refund", text: "مرتجع " + money(refundedFor(order.id)) }) : null
    ]));

    var customer = [];
    if (order.customer_name) customer.push(el("span", { text: order.customer_name }));
    if (order.customer_phone) {
      if (customer.length) customer.push(el("span", { text: " · " }));
      customer.push(el("a", { href: "tel:" + order.customer_phone, text: order.customer_phone }));
    }
    if (customer.length) nodes.push(el("div", { class: "cz-customer" }, customer));

    if (order.fulfillment === "delivery") {
      var place = [order.area, order.address].filter(Boolean).join(" · ");
      if (place) nodes.push(el("div", { class: "cz-customer", text: place }));
    }

    var items = el("div", { class: "cz-items" });
    (order.items || []).forEach(function (line) {
      items.appendChild(el("div", { class: "cz-item" }, [
        el("span", { html: "<b>" + escapeHtml(String(line.qty)) + "×</b> " + escapeHtml(line.name) }),
        el("span", { text: money(line.qty * line.price) })
      ]));
    });
    nodes.push(items);

    if (order.note) nodes.push(el("div", { class: "cz-note", text: "ملاحظة: " + order.note }));

    var sums = el("div", { class: "cz-sums" });
    if (order.fulfillment === "delivery") {
      sums.appendChild(el("div", { class: "row" }, [el("span", { text: "التوصيل" }), el("b", { text: money(order.delivery_fee) })]));
    }
    sums.appendChild(el("div", { class: "row" }, [el("span", { text: "الدفع" }), el("b", { text: PAY_LABEL[order.payment] || order.payment })]));
    sums.appendChild(el("div", { class: "row grand" }, [el("span", { text: "الإجمالي" }), el("span", { text: money(order.total) })]));
    if (refundedFor(order.id) > 0) {
      var net = Math.max(0, (Number(order.total) || 0) - refundedFor(order.id));
      sums.appendChild(el("div", { class: "row is-refund" }, [el("span", { text: "مرتجع" }), el("b", { text: "− " + money(refundedFor(order.id)) })]));
      sums.appendChild(el("div", { class: "row" }, [el("span", { text: "الصافي" }), el("b", { text: money(net) })]));
    }
    nodes.push(sums);

    var actions = el("div", { class: "cz-order-actions" });
    if (order.status === "new" || order.status === "pending") {
      actions.appendChild(el("button", { type: "button", class: "cz-btn is-ok", text: "قبول الطلب", onclick: function () { setStatus(order, "preparing"); } }));
    }
    if (order.status !== "done") {
      actions.appendChild(el("button", { type: "button", class: "cz-btn is-primary", text: "تم التسليم", onclick: function () { setStatus(order, "done"); } }));
    }
    var alreadyPrinted = !!state.printed[order.id];
    actions.appendChild(el("button", {
      type: "button", class: "cz-btn" + (alreadyPrinted ? "" : " is-primary"),
      text: alreadyPrinted ? "إعادة طبع" : "اطبع الفاتورة",
      onclick: function () { sendPrint(order); }
    }));
    actions.appendChild(el("button", {
      type: "button", class: "cz-btn", text: "طرق الطباعة",
      onclick: function () { openBridgeSheet(order); }
    }));
    actions.appendChild(el("button", {
      type: "button", class: "cz-btn", text: refundedFor(order.id) > 0 ? "مرتجع كمان" : "مرتجع",
      onclick: function () { openRefund(order); }
    }));
    actions.appendChild(el("button", { type: "button", class: "cz-btn is-danger", text: "رفض", onclick: function () { rejectOrder(order); } }));
    nodes.push(actions);

    box.innerHTML = "";
    nodes.forEach(function (node) { box.appendChild(node); });
  }

  function renderList() {
    var box = $("orders");
    box.innerHTML = "";
    var live = liveOrders();
    $("orders-count").textContent = String(live.length);
    if (!live.length) {
      box.appendChild(el("p", { class: "cz-muted", text: "مفيش طلبات لسه." }));
      return;
    }
    live.forEach(function (order) {
      var row = el("div", { class: "cz-row" + (order.id === state.activeId ? " is-active" : ""), onclick: function () { state.activeId = order.id; render(); } });
      row.appendChild(el("span", { class: "cz-row-no", text: "#" + shortId(order.id) }));
      row.appendChild(el("span", {}, [
        el("div", { class: "cz-row-sub", text: timeOf(order.created_at) + " · " + (order.customer_name || "بدون اسم") }),
        el("div", { class: "cz-row-sub", text: (STATUS_LABEL[order.status] || order.status) + " · " + (TYPE_LABEL[order.fulfillment] || "") + (refundedFor(order.id) > 0 ? " · مرتجع " + money(refundedFor(order.id)) : "") })
      ]));
      row.appendChild(el("span", { class: "cz-row-total", text: money(order.total) }));
      var buttons = el("div", { class: "cz-row-btns" });
      if (order.status === "new" || order.status === "pending") {
        buttons.appendChild(el("button", { type: "button", class: "cz-btn is-ok", text: "قبول", onclick: function (event) { event.stopPropagation(); setStatus(order, "preparing"); } }));
      }
      buttons.appendChild(el("button", { type: "button", class: "cz-btn", text: "طبع", onclick: function (event) { event.stopPropagation(); printOrder(order); } }));
      if (order.status !== "done") {
        buttons.appendChild(el("button", { type: "button", class: "cz-btn", text: "تم", onclick: function (event) { event.stopPropagation(); setStatus(order, "done"); } }));
      }
      buttons.appendChild(el("button", { type: "button", class: "cz-btn is-danger", text: "رفض", onclick: function (event) { event.stopPropagation(); rejectOrder(order); } }));
      row.appendChild(buttons);
      box.appendChild(row);
    });
  }

  function renderTotals() {
    var live = liveOrders();
    var cash = 0, vodafone = 0, delivery = 0, total = 0;
    live.forEach(function (order) {
      var amount = Number(order.total) || 0;
      total += amount;
      delivery += Number(order.delivery_fee) || 0;
      var method = String(order.payment || "cash");
      if (method === "vodafone_cash" || method === "vodafone") vodafone += amount;
      else cash += amount;
    });
    var box = $("totals");
    box.innerHTML = "";
    box.appendChild(el("span", {}, [el("span", { class: "cz-muted", text: "طلبات النهارده " }), el("b", { text: String(live.length) })]));
    box.appendChild(el("span", {}, [el("span", { class: "cz-muted", text: "كاش " }), el("b", { text: money(cash) })]));
    if (vodafone > 0) box.appendChild(el("span", {}, [el("span", { class: "cz-muted", text: "فودافون كاش " }), el("b", { text: money(vodafone) })]));
    box.appendChild(el("span", {}, [el("span", { class: "cz-muted", text: "توصيل " }), el("b", { text: money(delivery) })]));
    box.appendChild(el("span", { class: "spacer" }, [el("span", { class: "cz-muted", text: "الإجمالي " }), el("b", { text: money(total) })]));
  }

  /* ---------- تنبيه ---------- */

  function hideAlert() {
    var box = $("alert");
    if (box) box.hidden = true;
    if (state.alertTimer) { clearTimeout(state.alertTimer); state.alertTimer = null; }
  }

  function showAlert(order, count) {
    beep(3);
    var box = $("alert");
    box.innerHTML = "";
    var kids = [
      el("div", { class: "cz-alert-title", text: count > 1 ? "وصل " + count + " طلبات جديدة" : "طلب جديد" }),
      el("div", { class: "cz-alert-no", text: order.id === "TESTALERT" ? "تجربة" : "#" + shortId(order.id) }),
      el("div", { class: "cz-alert-sub", text: (order.customer_name || "عميل") + " · " + money(order.total) })
    ];
    if ((state.printMode === "dialog" || state.settings.printMethod === "bridge") && state.settings.autoPrint) {
      // تابلت: الفاتورة على بعد دوسة واحدة كبيرة.
      var actions = el("div", { class: "cz-alert-actions" });
      actions.appendChild(el("button", {
        type: "button", class: "cz-btn cz-alert-print", text: "اطبع الفاتورة",
        onclick: function (event) { event.stopPropagation(); hideAlert(); sendPrint(order); }
      }));
      actions.appendChild(el("button", {
        type: "button", class: "cz-btn cz-alert-dismiss", text: "طرق طباعة تانية",
        onclick: function (event) { event.stopPropagation(); hideAlert(); openBridgeSheet(order); }
      }));
      kids.push(actions);
    } else {
      kids.push(el("div", { class: "cz-alert-sub", text: "دوس في أي حتة عشان تقفل التنبيه" }));
    }
    box.appendChild(el("div", { class: "cz-alert-inner" }, kids));
    box.hidden = false;
    box.onclick = function () { hideAlert(); };
    if (state.alertTimer) clearTimeout(state.alertTimer);
    state.alertTimer = setTimeout(hideAlert, 9000);
  }

  /* ---------- الفاتورة ---------- */

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function setPageRule() {
    var width = state.settings.paper === "58" ? "58mm" : "80mm";
    var rule = document.getElementById("page-rule");
    if (!rule) {
      rule = document.createElement("style");
      rule.id = "page-rule";
      document.head.appendChild(rule);
    }
    rule.textContent = "@page { size: " + width + " auto; margin: 2mm; }";
  }

  function buildReceipt(order) {
    var lines = [];
    lines.push('<div class="r-head">');
    lines.push('<div class="r-name">بونتي</div>');
    lines.push('<div class="r-sub">RISTORANTE PONTE</div>');
    lines.push("</div>");
    lines.push('<div class="r-hr"></div>');
    lines.push('<div class="r-line"><span>طلب <span dir="ltr">#' + escapeHtml(shortId(order.id)) + "</span></span><span>" + escapeHtml(timeOf(order.created_at)) + "</span></div>");
    lines.push('<div class="r-line"><span>' + escapeHtml(dateOf(order.created_at)) + "</span><span>" + escapeHtml(TYPE_LABEL[order.fulfillment] || order.fulfillment) + "</span></div>");
    if (order.customer_name || order.customer_phone) {
      lines.push('<div class="r-hr"></div>');
      if (order.customer_name) lines.push('<div class="r-line"><span>العميل</span><span>' + escapeHtml(order.customer_name) + "</span></div>");
      if (order.customer_phone) lines.push('<div class="r-line"><span>الموبايل</span><span>' + escapeHtml(order.customer_phone) + "</span></div>");
      if (order.fulfillment === "delivery" && (order.area || order.address)) {
        lines.push('<div class="r-line"><span>العنوان</span><span>' + escapeHtml([order.area, order.address].filter(Boolean).join(" · ")) + "</span></div>");
      }
    }
    lines.push('<div class="r-hr"></div>');
    (order.items || []).forEach(function (line) {
      lines.push('<div class="r-item"><span class="q" dir="ltr">' + escapeHtml(String(line.qty)) + "×</span>"
        + '<span class="n">' + escapeHtml(line.name) + "</span>"
        + '<span dir="ltr">' + escapeHtml(String((Number(line.price) || 0) * (Number(line.qty) || 0))) + "</span></div>");
    });
    lines.push('<div class="r-hr"></div>');
    if (order.fulfillment === "delivery") {
      lines.push('<div class="r-line"><span>التوصيل</span><span>' + escapeHtml(String(Number(order.delivery_fee) || 0)) + "</span></div>");
    }
    lines.push('<div class="r-total"><span>الإجمالي</span><span>' + escapeHtml(String(Number(order.total) || 0)) + " ج.م</span></div>");
    lines.push('<div class="r-line"><span>الدفع</span><span>' + escapeHtml(PAY_LABEL[order.payment] || order.payment) + "</span></div>");
    if (order.paid_amount !== undefined && order.paid_amount !== null && order.paid_amount !== "") {
      lines.push('<div class="r-line"><span>المدفوع</span><span>' + escapeHtml(String(Number(order.paid_amount) || 0)) + "</span></div>");
      lines.push('<div class="r-line"><span>الباقي</span><span>' + escapeHtml(String(Number(order.change_due) || 0)) + "</span></div>");
    }
    if (order.note) {
      lines.push('<div class="r-note">ملاحظة: ' + escapeHtml(order.note) + "</div>");
    }
    lines.push('<div class="r-hr"></div>');
    lines.push('<div class="r-foot">إنشاء ابو عطالله</div>');
    lines.push('<div class="r-foot">شكرًا لطلبك من بونتي</div>');
    return '<div class="cz-receipt">' + lines.join("") + "</div>";
  }

  function printOrder(order) {
    var area = $("print-area");
    area.className = state.settings.paper === "58" ? "paper-58" : "paper-80";
    setPageRule();
    area.innerHTML = buildReceipt(order);
    state.printed[order.id] = Date.now();
    savePrinted();
    try {
      window.print();
    } catch (error) { /* لو المتصفح رفض الطباعة */ }
  }

  function printShift(summary) {
    var area = $("print-area");
    area.className = state.settings.paper === "58" ? "paper-58" : "paper-80";
    setPageRule();
    var rows = [
      '<div class="r-head"><div class="r-name">بونتي</div><div class="r-sub">RISTORANTE PONTE</div></div>',
      '<div class="r-hr"></div>',
      '<div class="r-line r-strong"><span>تقفيل شيفت</span><span>' + escapeHtml(timeOf(summary.to)) + "</span></div>",
      '<div class="r-line"><span>من</span><span>' + escapeHtml(timeOf(summary.from)) + "</span></div>",
      '<div class="r-line"><span>إلى</span><span>' + escapeHtml(timeOf(summary.to)) + "</span></div>",
      '<div class="r-hr"></div>',
      '<div class="r-line"><span>عدد الطلبات</span><span>' + escapeHtml(String(summary.count)) + "</span></div>",
      '<div class="r-line"><span>كاش</span><span>' + escapeHtml(String(summary.cash)) + " ج.م</span></div>"
    ];
    if (Number(summary.vodafone) > 0) {
      rows.push('<div class="r-line"><span>فودافون كاش</span><span>' + escapeHtml(String(summary.vodafone)) + " ج.م</span></div>");
    }
    rows.push('<div class="r-line"><span>رسوم التوصيل</span><span>' + escapeHtml(String(summary.delivery)) + " ج.م</span></div>");
    rows.push('<div class="r-total"><span>' + (Number(summary.refunded) > 0 ? "الإجمالي قبل المرتجع" : "الإجمالي") + '</span><span>' + escapeHtml(String(summary.total)) + " ج.م</span></div>");
    if (Number(summary.refunded) > 0) {
      rows.push('<div class="r-line"><span>مرتجع</span><span>- ' + escapeHtml(String(summary.refunded)) + " ج.م</span></div>");
      rows.push('<div class="r-total"><span>صافي الكاش</span><span>' + escapeHtml(String(summary.netCash)) + " ج.م</span></div>");
    }
    rows.push('<div class="r-hr"></div>');
    rows.push('<div class="r-foot">إنشاء ابو عطالله</div>');
    area.innerHTML = '<div class="cz-receipt">' + rows.join("") + "</div>";
    try { window.print(); } catch (error) { /* ignore */ }
  }

  /* ---------- الطباعة على أندرويد ----------
     1) من النظام: نافذة طباعة أندرويد → خدمة الطباعة على الجهاز → الطابعة على الواي فاي.
     2) عبر تطبيق وسيط: الفاتورة بتتبعت ESC/POS خام لتطبيق زي RawBT بلينك rawbt:. */
  var ESC = "\x1b", GS = "\x1d";

  var CP1256_TABLE = "\u0000\u0001\u0002\u0003\u0004\u0005\u0006\u0007\u0008\u0009\u000a\u000b\u000c\u000d\u000e\u000f\u0010\u0011\u0012\u0013\u0014\u0015\u0016\u0017\u0018\u0019\u001a\u001b\u001c\u001d\u001e\u001f\u0020\u0021\u0022\u0023\u0024\u0025\u0026\u0027\u0028\u0029\u002a\u002b\u002c\u002d\u002e\u002f\u0030\u0031\u0032\u0033\u0034\u0035\u0036\u0037\u0038\u0039\u003a\u003b\u003c\u003d\u003e\u003f\u0040\u0041\u0042\u0043\u0044\u0045\u0046\u0047\u0048\u0049\u004a\u004b\u004c\u004d\u004e\u004f\u0050\u0051\u0052\u0053\u0054\u0055\u0056\u0057\u0058\u0059\u005a\u005b\u005c\u005d\u005e\u005f\u0060\u0061\u0062\u0063\u0064\u0065\u0066\u0067\u0068\u0069\u006a\u006b\u006c\u006d\u006e\u006f\u0070\u0071\u0072\u0073\u0074\u0075\u0076\u0077\u0078\u0079\u007a\u007b\u007c\u007d\u007e\u007f\u20ac\u067e\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0679\u2039\u0152\u0686\u0698\u0688\u06af\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u06a9\u2122\u0691\u203a\u0153\u200c\u200d\u06ba\u00a0\u060c\u00a2\u00a3\u00a4\u00a5\u00a6\u00a7\u00a8\u00a9\u06be\u00ab\u00ac\u00ad\u00ae\u00af\u00b0\u00b1\u00b2\u00b3\u00b4\u00b5\u00b6\u00b7\u00b8\u00b9\u061b\u00bb\u00bc\u00bd\u00be\u061f\u06c1\u0621\u0622\u0623\u0624\u0625\u0626\u0627\u0628\u0629\u062a\u062b\u062c\u062d\u062e\u062f\u0630\u0631\u0632\u0633\u0634\u0635\u0636\u00d7\u0637\u0638\u0639\u063a\u0640\u0641\u0642\u0643\u00e0\u0644\u00e2\u0645\u0646\u0647\u0648\u00e7\u00e8\u00e9\u00ea\u00eb\u0649\u064a\u00ee\u00ef\u064b\u064c\u064d\u064e\u00f4\u064f\u0650\u00f7\u0651\u00f9\u0652\u00fb\u00fc\u200e\u200f\u06d2";
  var arMaps = null;
  function arTable(tableString) {
    var map = {};
    for (var i = 0; i < tableString.length; i += 1) {
      var ch = tableString.charAt(i);
      if (map[ch] === undefined) map[ch] = i;
    }
    return map;
  }
  function arMapsReady() {
    if (arMaps) return arMaps;
    arMaps = { cp1256: arTable(CP1256_TABLE) };
    return arMaps;
  }

  // الطابعة هي اللي بتشكّل العربي لو بتدعمه. إحنا بنبعت الحروف الخام في صفحة الحروف.
  function normalizeDigits(text) {
    var out = "";
    var map = { "\u0660": "0", "\u0661": "1", "\u0662": "2", "\u0663": "3", "\u0664": "4",
      "\u0665": "5", "\u0666": "6", "\u0667": "7", "\u0668": "8", "\u0669": "9",
      "\u066b": ".", "\u066c": ",", "\u066a": "%" };
    for (var i = 0; i < text.length; i += 1) {
      var ch = text.charAt(i);
      out += map[ch] === undefined ? ch : map[ch];
    }
    return out;
  }

  function encodeForPage(text, page) {
    var map = arMapsReady().cp1256;
    var prepared = normalizeDigits(String(text || ""));
    var out = [];
    for (var i = 0; i < prepared.length; i += 1) {
      var code = prepared.charCodeAt(i);
      if (code < 0x7f) { out.push(code); continue; }
      var mapped = map[prepared.charAt(i)];
      out.push(mapped === undefined ? 0x3f : mapped);
    }
    return out;
  }

  function b64FromBytes(bytes) {
    var binary = "";
    for (var i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }

  function b64FromText(value) {
    return btoa(unescape(encodeURIComponent(String(value || ""))));
  }

  function receiptRows(order) {
    var cols = state.settings.paper === "58" ? 32 : 48;
    var rule = new Array(cols + 1).join("-");
    var rows = [];
    function row(label, value) {
      var l = String(value == null ? "" : value);
      var r = String(label == null ? "" : label);
      var space = cols - l.length - r.length;
      if (space < 1) space = 1;
      rows.push(r + new Array(space + 1).join(" ") + l);
    }
    rows.push("PONTE");
    rows.push("RISTORANTE PONTE");
    rows.push(rule);
    row("طلب #" + shortId(order.id), timeOf(order.created_at));
    row(dateOf(order.created_at), TYPE_LABEL[order.fulfillment] || order.fulfillment || "");
    if (order.customer_name) row("العميل", order.customer_name);
    if (order.customer_phone) row("الموبايل", order.customer_phone);
    if (order.fulfillment === "delivery" && (order.area || order.address)) {
      row("العنوان", [order.area, order.address].filter(Boolean).join(" - "));
    }
    rows.push(rule);
    (order.items || []).forEach(function (line) {
      var amount = (Number(line.price) || 0) * (Number(line.qty) || 0);
      row(String(line.qty) + "x " + line.name, String(amount));
    });
    rows.push(rule);
    if (order.fulfillment === "delivery") row("التوصيل", String(Number(order.delivery_fee) || 0));
    row("الإجمالي", String(Number(order.total) || 0) + " ج.م");
    row("الدفع", PAY_LABEL[order.payment] || order.payment || "");
    if (order.paid_amount !== undefined && order.paid_amount !== null && order.paid_amount !== "") {
      row("المدفوع", String(Number(order.paid_amount) || 0));
      row("الباقي", String(Number(order.change_due) || 0));
    }
    if (order.note) { rows.push(rule); rows.push("ملاحظة: " + order.note); }
    rows.push(rule);
    rows.push("شكرًا لطلبك من بونتي");
    rows.push("");
    return rows;
  }

  // ESC/POS: تهيئة، صفحة حروف عربية، توسيط الاسم، محاذاة يمين، ثم قص الورق.
  function buildEscPos(order) {
    var rows = receiptRows(order);
    var text = "";
    text += ESC + "@";
    text += ESC + "t" + String.fromCharCode(48);   // WPC1256 (عربي)
    text += ESC + "a" + String.fromCharCode(1);
    text += GS + "!" + String.fromCharCode(0x11);
    text += "PONTE" + "\n";
    text += GS + "!" + String.fromCharCode(0x00);
    text += "RISTORANTE PONTE" + "\n";
    text += ESC + "a" + String.fromCharCode(2);
    for (var i = 2; i < rows.length; i += 1) text += rows[i] + "\n";
    text += "\n\n\n";
    text += GS + "V" + String.fromCharCode(66) + String.fromCharCode(0);
    return text;
  }

  function markPrinted(order) {
    state.printed[order.id] = Date.now();
    savePrinted();
  }

  function bridgeSend(order, how) {
    var target;
    if (how === "text") {
      // التطبيق الوسيط بيحوّل UTF-8 لصفحة حروف الطابعة بنفسه
      target = "rawbt:data:text/plain;base64," + b64FromText(receiptRows(order).join("\n"));
    } else {
      var bytes = encodeForPage(buildEscPos(order), "cp1256");
      target = "rawbt:base64," + b64FromBytes(bytes);
    }
    markPrinted(order);
    try { window.location.href = target; } catch (error) { /* المتصفح رفض */ }
    return target;
  }

  function sendPrint(order) {
    if (state.settings.printMethod === "bridge") {
      bridgeSend(order, "cp1256");
      return;
    }
    printOrder(order);
  }

  function openBridgeSheet(order) {
    openModal(function (card) {
      card.appendChild(el("h2", { text: "طباعة الفاتورة" }));
      card.appendChild(el("p", { class: "cz-hint", text: "لو الطابعة ظاهرة في نافذة طباعة أندرويد استعمل «طباعة من النظام». لو مش ظاهرة، ابعت الفاتورة لتطبيق وسيط زي RawBT." }));
      var actions = el("div", { class: "cz-modal-actions" });
      actions.appendChild(el("button", {
        type: "button", class: "cz-btn is-primary", text: "ESC/POS (CP1256)",
        onclick: function () { bridgeSend(order, "cp1256"); closeModal(); }
      }));
      actions.appendChild(el("button", {
        type: "button", class: "cz-btn", text: "نص لتطبيق وسيط",
        onclick: function () { bridgeSend(order, "text"); closeModal(); }
      }));
      actions.appendChild(el("button", {
        type: "button", class: "cz-btn", text: "طباعة من النظام",
        onclick: function () { closeModal(); printOrder(order); }
      }));
      card.appendChild(actions);
      var extra = el("div", { class: "cz-modal-actions" });
      extra.appendChild(el("button", {
        type: "button", class: "cz-btn", text: "نسخ الفاتورة كنص",
        onclick: function () {
          var plain = receiptRows(order).join("\n");
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(plain).then(function () { closeModal(); });
          }
        }
      }));
      extra.appendChild(el("button", { type: "button", class: "cz-btn", text: "إلغاء", onclick: closeModal }));
      card.appendChild(extra);
    });
  }

  /* ---------- المرتجع ---------- */

  var REFUND_REASONS = ["الطلب غلط", "العميل رجع الطلب", "نقص صنف", "تأخير", "مبلغ زيادة"];

  // نفس شكل الفاتورة، بس للمرتجع.
  function refundRows(refund, order) {
    var cols = state.settings.paper === "58" ? 32 : 48;
    var rule = new Array(cols + 1).join("-");
    var rows = [];
    rows.push("PONTE");
    rows.push("مرتجع");
    rows.push(rule);
    if (order) rows.push("طلب #" + shortId(order.id));
    rows.push("المبلغ: " + Number(refund.amount) + " ج.م");
    if (refund.reason) rows.push("السبب: " + refund.reason);
    rows.push(timeOf(refund.created_at) + " · " + dateOf(refund.created_at));
    rows.push(rule);
    rows.push("إنشاء ابو عطالله");
    rows.push("");
    return rows;
  }

  function printRefundSlip(refund, order) {
    if (state.settings.printMethod === "bridge") {
      try { window.location.href = "rawbt:data:text/plain;base64," + b64FromText(refundRows(refund, order).join("\n")); } catch (error) { /* المتصفح رفض */ }
      return;
    }
    var area = $("print-area");
    area.className = state.settings.paper === "58" ? "paper-58" : "paper-80";
    setPageRule();
    var rows = [
      '<div class="r-head"><div class="r-name">بونتي</div><div class="r-sub">مرتجع</div></div>',
      '<div class="r-hr"></div>'
    ];
    if (order) rows.push('<div class="r-line"><span>طلب <span dir="ltr">#' + escapeHtml(shortId(order.id)) + "</span></span><span>" + escapeHtml(timeOf(order.created_at)) + "</span></div>");
    rows.push('<div class="r-total"><span>المبلغ</span><span>' + escapeHtml(String(Number(refund.amount) || 0)) + " ج.م</span></div>");
    if (refund.reason) rows.push('<div class="r-line"><span>السبب</span><span>' + escapeHtml(refund.reason) + "</span></div>");
    rows.push('<div class="r-line"><span>' + escapeHtml(dateOf(refund.created_at)) + "</span><span>" + escapeHtml(timeOf(refund.created_at)) + "</span></div>");
    rows.push('<div class="r-hr"></div>');
    rows.push('<div class="r-foot">إنشاء ابو عطالله</div>');
    area.innerHTML = '<div class="cz-receipt">' + rows.join("") + "</div>";
    try { window.print(); } catch (error) { /* لو المتصفح رفض الطباعة */ }
  }

  function saveRefund(order, amount, reason, doPrint) {
    api("/api/cashier/refund", {
      body: { order_id: order ? order.id : "", amount: amount, reason: reason }
    })
      .then(function (data) {
        var refund = (data && data.refund) || null;
        if (refund) {
          state.refunds = [refund].concat(state.refunds || []);
          buildRefundMap();
        }
        closeModal();
        render();
        if (refund && doPrint) printRefundSlip(refund, order);
        toast(refund ? "المرتجع اتسجل: " + money(refund.amount) : "المرتجع اتسجل.");
      })
      .catch(function (error) { window.alert(error.message || "معرفناش نسجل المرتجع."); });
  }

  function openRefund(order) {
    var refunded = order ? refundedFor(order.id) : 0;
    var remaining = order ? Math.max(0, (Number(order.total) || 0) - refunded) : 0;
    if (order && remaining <= 0) {
      window.alert("الطلب ده اترجع بالكامل (" + money(refunded) + ").");
      return;
    }
    openModal(function (card) {
      card.appendChild(el("h2", { text: order ? "مرتجع للطلب #" + shortId(order.id) : "مرتجع" }));
      if (order) {
        card.appendChild(el("p", {
          class: "cz-hint",
          text: "إجمالي الطلب " + money(order.total)
            + (refunded > 0 ? " · اترجع منه " + money(refunded) : "")
            + " · الباقي " + money(remaining)
        }));
      } else {
        card.appendChild(el("p", { class: "cz-hint", text: "مرتجع من غير طلب. المبلغ اللي رجع للعميل." }));
      }

      var amount = el("input", {
        id: "rf-amount", type: "number", inputmode: "decimal", min: "0", step: "0.5",
        value: order ? String(remaining) : "", placeholder: "0"
      });
      card.appendChild(el("label", { class: "cz-field" }, ["المبلغ", amount]));

      var reason = el("input", { id: "rf-reason", type: "text", autocomplete: "off", placeholder: "السبب" });
      card.appendChild(el("label", { class: "cz-field" }, ["السبب", reason]));

      var chips = el("div", { class: "cz-new-chips" });
      REFUND_REASONS.forEach(function (label) {
        chips.appendChild(el("button", {
          type: "button", class: "cz-btn is-small", text: label,
          onclick: function () { reason.value = label; }
        }));
      });
      card.appendChild(chips);

      function submit(doPrint) {
        var value = Number(amount.value);
        if (!(value > 0)) { window.alert("اكتب مبلغ المرتجع."); return; }
        if (order && value > remaining + 0.001) {
          window.alert("المبلغ أكبر من الباقي من الطلب (" + money(remaining) + ").");
          return;
        }
        saveRefund(order, value, String(reason.value || "").trim(), doPrint);
      }

      var actions = el("div", { class: "cz-modal-actions" });
      actions.appendChild(el("button", { type: "button", class: "cz-btn is-primary", text: "سجّل واطبع إشعار المرتجع", onclick: function () { submit(true); } }));
      actions.appendChild(el("button", { type: "button", class: "cz-btn", text: "سجّل من غير طباعة", onclick: function () { submit(false); } }));
      actions.appendChild(el("button", { type: "button", class: "cz-btn", text: "إلغاء", onclick: closeModal }));
      card.appendChild(actions);
    });
  }

  /* ---------- إجراءات ---------- */

  function setStatus(order, status) {
    api("/api/cashier/action", { body: { action: "status", id: order.id, status: status } })
      .then(function () {
        order.status = status;
        render();
      })
      .catch(function (error) { window.alert(error.message || "معرفناش نغيّر حالة الطلب."); });
  }

  function rejectOrder(order) {
    if (!window.confirm("ترفض الطلب #" + shortId(order.id) + "؟ هيختفي من الشاشة ومن عند العميل، ويفضل محفوظ في لوحة المطعم.")) return;
    api("/api/cashier/action", { body: { action: "reject", id: order.id } })
      .then(function () {
        order.deleted_at = new Date().toISOString();
        if (state.activeId === order.id) state.activeId = null;
        render();
      })
      .catch(function (error) { window.alert(error.message || "معرفناش نرفض الطلب."); });
  }

  /* ---------- المودالات ---------- */

  function openModal(build) {
    var card = $("modal-card");
    card.innerHTML = "";
    build(card);
    $("modal").hidden = false;
  }

  function closeModal() { $("modal").hidden = true; }

  function openSettings() {
    openModal(function (card) {
      card.appendChild(el("h2", { text: "إعدادات الكاشير" }));

      var paper = el("select", { id: "set-paper" }, [
        el("option", { value: "80", text: "٨٠ مم (الافتراضي)" }),
        el("option", { value: "58", text: "٥٨ مم" })
      ]);
      paper.value = state.settings.paper;
      card.appendChild(el("label", { class: "cz-field" }, ["عرض ورق الطابعة", paper]));

      var auto = el("input", { type: "checkbox", id: "set-auto" });
      auto.checked = state.settings.autoPrint;
      card.appendChild(el("label", { class: "cz-check" }, [auto, el("span", { text: "طباعة الطلبات الجديدة لوحدها" })]));

      var modeSelect = el("select", { id: "set-print-method" }, [
        el("option", { value: "auto", text: "تلقائي (لابتوب بكيوسك / تابلت بنافذة)" }),
        el("option", { value: "system", text: "طباعة من النظام (نافذة أندرويد)" }),
        el("option", { value: "bridge", text: "طباعة عبر تطبيق وسيط (ESC/POS)" })
      ]);
      modeSelect.value = state.settings.printMethod || "auto";
      card.appendChild(el("label", { class: "cz-field" }, ["طريقة الطباعة", modeSelect]));
      card.appendChild(el("p", { class: "cz-hint", text: "الجهاز الحالي: " + (state.printMode === "dialog" ? "تابلت (نافذة طباعة)" : "لابتوب (كيوسك)") }));

      var sound = el("input", { type: "checkbox", id: "set-sound" });
      sound.checked = state.settings.sound;
      card.appendChild(el("label", { class: "cz-check" }, [sound, el("span", { text: "صوت تنبيه لما ييجي طلب" })]));

      var actions = el("div", { class: "cz-modal-actions" });
      actions.appendChild(el("button", { type: "button", class: "cz-btn", text: "تجربة الصوت", onclick: function () { unlockAudio(); beep(2); } }));
      actions.appendChild(el("button", {
        type: "button", class: "cz-btn", text: "اطبع فاتورة تجريبية", onclick: function () {
          printOrder({
            id: "TEST01", created_at: new Date().toISOString(), fulfillment: "delivery",
            customer_name: "فاتورة تجريبية", customer_phone: "01000000000",
            area: "منقطين", address: "تجربة الطابعة",
            items: [{ name: "بيتزا ميكس (كبير)", qty: 1, price: 130 }, { name: "كريب فراخ", qty: 2, price: 60 }],
            delivery_fee: 10, total: 260, payment: "cash", note: "لو الفاتورة دي طلعت صح، الطابعة جاهزة."
          });
        }
      }));
      actions.appendChild(el("button", { type: "button", class: "cz-btn", text: "جرّب تنبيه الطلب", onclick: function () { closeModal(); showAlert({ id: "TESTALERT", customer_name: "طلب تجريبي", total: 0 }, 1); } }));
      actions.appendChild(el("button", {
        type: "button", class: "cz-btn is-primary", text: "حفظ", onclick: function () {
          state.settings.paper = paper.value === "58" ? "58" : "80";
          state.settings.autoPrint = auto.checked;
          state.settings.sound = sound.checked;
          state.settings.printMode = "";
          state.settings.printMethod = modeSelect.value === "system" || modeSelect.value === "bridge" ? modeSelect.value : "auto";
          state.printMode = resolvePrintMode();
          saveSettings();
          paintSettingsButtons();
          closeModal();
          setPageRule();
        }
      }));
      actions.appendChild(el("button", { type: "button", class: "cz-btn", text: "إلغاء", onclick: closeModal }));
      card.appendChild(actions);
    });
  }

  function openShift() {
    var from = state.shiftStart || dayStartIso();
    api("/api/cashier/shift", { body: { from: from } })
      .then(function (summary) {
        openModal(function (card) {
          card.appendChild(el("h2", { text: "تقفيل الشيفت" }));
          var summaryRows = [
            el("div", { class: "row" }, [el("span", { text: "من" }), el("b", { text: timeOf(summary.from) + " · " + dateOf(summary.from) })]),
            el("div", { class: "row" }, [el("span", { text: "إلى" }), el("b", { text: timeOf(summary.to) })]),
            el("div", { class: "row" }, [el("span", { text: "عدد الطلبات" }), el("b", { text: String(summary.count) })]),
            el("div", { class: "row" }, [el("span", { text: "كاش" }), el("b", { text: money(summary.cash) })])
          ];
          // لو فيه طلبات قديمة متسجلة فودافون كاش، بتظهر في تقفيل الشيفت زي ما هي.
          if (Number(summary.vodafone) > 0) {
            summaryRows.push(el("div", { class: "row" }, [el("span", { text: "فودافون كاش" }), el("b", { text: money(summary.vodafone) })]));
          }
          summaryRows.push(el("div", { class: "row" }, [el("span", { text: "رسوم التوصيل" }), el("b", { text: money(summary.delivery) })]));
          summaryRows.push(el("div", { class: "row grand" }, [el("span", { text: Number(summary.refunded) > 0 ? "الإجمالي قبل المرتجع" : "الإجمالي" }), el("span", { text: money(summary.total) })]));
          if (Number(summary.refunded) > 0) {
            summaryRows.push(el("div", { class: "row is-refund" }, [el("span", { text: "مرتجع" + (Number(summary.refundCount) > 0 ? " (" + summary.refundCount + ")" : "") }), el("b", { text: "− " + money(summary.refunded) })]));
            summaryRows.push(el("div", { class: "row grand" }, [el("span", { text: "صافي الكاش" }), el("span", { text: money(summary.netCash) })]));
          }
          var rows = el("div", { class: "cz-summary" }, summaryRows);
          card.appendChild(rows);
          card.appendChild(el("p", { class: "cz-muted", text: "الطلبات المرفوضة والمحذوفة مش داخلة في الحساب، والمرتجعات بتتخصم من الصافي." }));
          var actions = el("div", { class: "cz-modal-actions" });
          actions.appendChild(el("button", { type: "button", class: "cz-btn", text: "اطبع تقفيل الشيفت", onclick: function () { printShift(summary); } }));
          actions.appendChild(el("button", {
            type: "button", class: "cz-btn is-primary", text: "اقفل الشيفت وابدأ من دلوقتي", onclick: function () {
              saveShift(new Date().toISOString());
              closeModal();
            }
          }));
          actions.appendChild(el("button", { type: "button", class: "cz-btn", text: "إلغاء", onclick: closeModal }));
          card.appendChild(actions);
        });
      })
      .catch(function (error) { window.alert(error.message || "معرفناش نجيب أرقام الشيفت."); });
  }

  /* ---------- التشغيل الأول ---------- */


  /* ---------- طلب جديد من الكاشير ---------- */
  var KEY_LAST = "bonte.cashier.lastOrder";
  var SIZE_ORDER = ["وسط", "كبير"];

  function sizeOf(name) {
    var value = String(name || "").trim();
    var match = value.match(/\s*\((وسط|كبير)\)\s*$/);
    if (!match) return null;
    return { size: match[1], base: value.slice(0, match.index).trim() };
  }

  // نفس تقسيم تطبيق العميل: كل مقاس صنف لوحده، وبيتجمعوا تحت اسم واحد.
  function buildProducts(categories) {
    var products = [];
    (categories || []).forEach(function (cat) {
      var groups = {}, order = [];
      (cat.items || []).forEach(function (item) {
        if (!item.available) return;
        var info = sizeOf(item.name);
        var base = info ? info.base : item.name;
        var key = cat.id + "|" + base;
        if (!groups[key]) {
          groups[key] = { key: key, name: base, category: cat.name, categoryId: cat.id, variants: [] };
          order.push(groups[key]);
        }
        groups[key].variants.push({ size: info ? info.size : "", item: item });
      });
      order.forEach(function (product) {
        product.variants.sort(function (a, b) {
          var ai = SIZE_ORDER.indexOf(a.size), bi = SIZE_ORDER.indexOf(b.size);
          if (ai < 0) ai = 99;
          if (bi < 0) bi = 99;
          return ai - bi;
        });
        products.push(product);
      });
    });
    return products;
  }

  function loadLastOrder() {
    try { state.lastOrderId = localStorage.getItem(KEY_LAST) || null; } catch (error) { state.lastOrderId = null; }
  }
  function saveLastOrder(id) {
    state.lastOrderId = id || null;
    try {
      if (id) localStorage.setItem(KEY_LAST, id);
      else localStorage.removeItem(KEY_LAST);
    } catch (error) { /* ignore */ }
  }

  function toast(message) {
    var box = $("toast");
    if (!box) return;
    box.textContent = message;
    box.hidden = false;
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () { box.hidden = true; }, 4000);
  }

  function openNewOrder() {
    $("new-order").hidden = false;
    $("no-last").hidden = !state.lastOrderId;
    if (state.menu) { renderNewOrder(); return; }
    $("no-items").innerHTML = '<div class="cz-empty">بنجيب المنيو…</div>';
    api("/api/menu", { method: "GET" })
      .then(function (data) {
        state.menu = {
          products: buildProducts(data.categories || []),
          areas: (data.areas || []).filter(function (area) { return area && area.name; })
        };
        renderNewOrder();
      })
      .catch(function (error) {
        $("no-items").innerHTML = "";
        $("no-items").appendChild(el("div", { class: "cz-empty", text: (error && error.message) || "معرفناش نجيب المنيو." }));
      });
  }

  function closeNewOrder() {
    $("new-order").hidden = true;
  }

  function renderNewOrder() {
    renderNewCats();
    renderNewItems();
    renderNewCart();
    renderNewTypes();
  }

  function renderNewCats() {
    var box = $("no-cats");
    box.innerHTML = "";
    var cats = [{ id: "", name: "الكل" }];
    (state.menu ? state.menu.products : []).forEach(function (product) {
      if (!cats.some(function (cat) { return cat.id === product.categoryId; })) {
        cats.push({ id: product.categoryId, name: product.category });
      }
    });
    cats.forEach(function (cat) {
      box.appendChild(el("button", {
        type: "button",
        class: "cz-chip" + (state.newCat === cat.id ? " is-on" : ""),
        text: cat.name,
        onclick: function () { state.newCat = cat.id; renderNewCats(); renderNewItems(); }
      }));
    });
  }

  function renderNewItems() {
    var box = $("no-items");
    var query = String(($("no-search") && $("no-search").value) || "").trim();
    box.innerHTML = "";
    var products = (state.menu ? state.menu.products : []).filter(function (product) {
      if (state.newCat && product.categoryId !== state.newCat) return false;
      if (query && product.name.indexOf(query) < 0 && product.category.indexOf(query) < 0) return false;
      return true;
    });
    if (!products.length) {
      box.appendChild(el("div", { class: "cz-empty", text: "مفيش أصناف متاحة هنا." }));
      return;
    }
    products.forEach(function (product) {
      var card = el("div", { class: "cz-item-card" });
      card.appendChild(el("div", { class: "cz-item-name", text: product.name }));
      card.appendChild(el("div", { class: "cz-item-cat", text: product.category }));
      var row = el("div", { class: "cz-item-sizes" });
      product.variants.forEach(function (variant) {
        row.appendChild(el("button", {
          type: "button",
          class: "cz-size",
          onclick: function () { cartAdd(variant); },
          html: (variant.size ? '<span class="s">' + escapeHtml(variant.size) + "</span>" : "")
            + '<span class="p">' + escapeHtml(money(variant.item.price)) + "</span>"
        }));
      });
      card.appendChild(row);
      box.appendChild(card);
    });
  }

  function cartAdd(variant) {
    var existing = state.cart.filter(function (line) { return line.id === variant.item.id; })[0];
    if (existing) {
      existing.qty += 1;
      toast("«" + variant.item.name + "» موجود في الفاتورة — الكمية بقت " + existing.qty);
    }
    else {
      state.cart.push({
        id: variant.item.id,
        name: variant.item.name,
        size: variant.size || "",
        price: Number(variant.item.price) || 0,
        qty: 1
      });
    }
    renderNewCart();
  }

  function cartQty(id, delta) {
    var line = state.cart.filter(function (row) { return row.id === id; })[0];
    if (!line) return;
    line.qty += delta;
    if (line.qty < 1) state.cart = state.cart.filter(function (row) { return row.id !== id; });
    renderNewCart();
  }

  function cartSetQty(id, value) {
    var line = state.cart.filter(function (row) { return row.id === id; })[0];
    if (!line) return;
    var qty = Math.floor(Number(value) || 0);
    if (qty < 1) { cartRemove(id); return; }
    line.qty = Math.min(qty, 999);
    renderNewCart();
  }

  function cartRemove(id) {
    state.cart = state.cart.filter(function (row) { return row.id !== id; });
    renderNewCart();
  }

  function cartTotal() {
    var sum = 0;
    state.cart.forEach(function (line) { sum += line.price * line.qty; });
    return sum + (state.newType === "delivery" ? areaFee() : 0);
  }

  function areaFee() {
    if (!state.menu) return 0;
    var found = (state.menu.areas || []).filter(function (area) { return area.name === state.newArea; })[0];
    return found && found.fee !== null && found.fee !== undefined ? Number(found.fee) || 0 : 0;
  }

  function renderNewCart() {
    var box = $("no-lines");
    box.innerHTML = "";
    if (!state.cart.length) {
      box.appendChild(el("div", { class: "cz-empty", text: "السلة فاضية. دوس على صنف يضاف." }));
    }
    state.cart.forEach(function (line) {
      var row = el("div", { class: "cz-cart-line" });
      row.appendChild(el("div", { class: "cz-cart-name" }, [
        el("div", { class: "n", text: line.name }),
        el("div", { class: "p", text: money(line.price) + " × " + line.qty })
      ]));
      var qty = el("div", { class: "cz-cart-qty" });
      qty.appendChild(el("button", { type: "button", class: "cz-qbtn", text: "−", onclick: function () { cartQty(line.id, -1); } }));
      var num = el("input", { class: "cz-qnum", type: "number", inputmode: "numeric", min: "1", step: "1", value: String(line.qty), "aria-label": "الكمية" });
      num.addEventListener("change", function () { cartSetQty(line.id, num.value); });
      qty.appendChild(num);
      qty.appendChild(el("button", { type: "button", class: "cz-qbtn", text: "+", onclick: function () { cartQty(line.id, 1); } }));
      row.appendChild(qty);
      row.appendChild(el("button", { type: "button", class: "cz-qbtn is-del", text: "✕", onclick: function () { cartRemove(line.id); } }));
      box.appendChild(row);
    });
    var count = 0;
    state.cart.forEach(function (line) { count += line.qty; });
    $("no-count").textContent = count + (count === 1 ? " صنف" : " أصناف");
    $("no-total").textContent = money(cartTotal());
    $("no-confirm").disabled = !state.cart.length;
    renderNewFields();
    renderNewCash();
  }

  function renderNewTypes() {
    var box = $("no-types");
    box.innerHTML = "";
    [["pickup", "استلام"], ["delivery", "توصيل"], ["dinein", "صالة"]].forEach(function (pair) {
      box.appendChild(el("button", {
        type: "button",
        class: "cz-chip" + (state.newType === pair[0] ? " is-on" : ""),
        text: pair[1],
        onclick: function () { state.newType = pair[0]; renderNewCart(); }
      }));
    });
    var pays = $("no-pays");
    pays.innerHTML = "";
    // الدفع كاش بس في الكاشير.
    [["cash", "كاش"]].forEach(function (pair) {
      pays.appendChild(el("button", {
        type: "button",
        class: "cz-chip" + (state.newPay === pair[0] ? " is-on" : ""),
        text: pair[1],
        onclick: function () {
          state.newPay = pair[0];
          if (pair[0] !== "cash") { state.newPaid = ""; var paidBox = $("no-paid"); if (paidBox) paidBox.value = ""; }
          renderNewTypes();
          renderNewCash();
        }
      }));
    });
  }

  var QUICK_CASH = [10, 20, 50, 100, 200, 500];

  function setPaid(value) {
    var paid = Math.max(0, Math.round(Number(value) || 0));
    state.newPaid = paid;
    var input = $("no-paid");
    if (input) input.value = String(paid);
    paintChange();
  }

  function paintChange() {
    var box = $("no-change");
    var wrap = $("no-cash-change");
    if (!box) return;
    if (state.newPaid === "" || state.newPaid === null) {
      box.textContent = "—";
      if (wrap) wrap.className = "cz-cash-change";
      return;
    }
    var diff = (Number(state.newPaid) || 0) - cartTotal();
    if (diff < 0) {
      box.textContent = "ناقص " + money(Math.abs(diff));
      if (wrap) wrap.className = "cz-cash-change is-short";
    } else {
      box.textContent = money(diff);
      if (wrap) wrap.className = "cz-cash-change is-ok";
    }
  }

  function renderNewCash() {
    var box = $("no-cash-quick");
    var wrap = $("no-cash");
    if (!box) return;
    if (wrap) wrap.hidden = state.newPay !== "cash";
    box.innerHTML = "";
    QUICK_CASH.forEach(function (value) {
      box.appendChild(el("button", {
        type: "button",
        text: String(value),
        onclick: function () { setPaid(Number(state.newPaid || 0) + value); }
      }));
    });
    box.appendChild(el("button", {
      type: "button",
      class: "is-clear",
      text: "مسح",
      onclick: function () { state.newPaid = ""; var input = $("no-paid"); if (input) input.value = ""; paintChange(); }
    }));
    var input = $("no-paid");
    if (input && document.activeElement !== input) input.value = state.newPaid === "" ? "" : String(state.newPaid);
    paintChange();
  }

  function renderNewFields() {
    var delivery = state.newType === "delivery";
    $("no-area-wrap").hidden = !delivery;
    $("no-address-wrap").hidden = !delivery;
    var select = $("no-area");
    if (delivery) {
      var areas = (state.menu && state.menu.areas) || [];
      select.innerHTML = "";
      select.appendChild(el("option", { value: "", text: areas.length ? "اختار المنطقة" : "مفيش مناطق متظبطة" }));
      areas.forEach(function (area) {
        select.appendChild(el("option", { value: area.name, text: area.name + (area.fee ? " · " + area.fee + " ج.م" : "") }));
      });
      select.value = state.newArea || "";
      if (state.newArea && !areas.some(function (area) { return area.name === state.newArea; })) state.newArea = "";
    }
  }

  function confirmNewOrder() {
    if (!state.cart.length) { toast("السلة فاضية."); return; }
    var payload = {
      items: state.cart.map(function (line) { return { id: line.id, qty: line.qty }; }),
      fulfillment: state.newType,
      payment: state.newPay,
      note: String(($("no-note") && $("no-note").value) || "").trim(),
      name: String(($("no-name") && $("no-name").value) || "").trim(),
      phone: String(($("no-phone") && $("no-phone").value) || "").trim(),
      area: state.newType === "delivery" ? state.newArea : "",
      address: state.newType === "delivery" ? String(($("no-address") && $("no-address").value) || "").trim() : ""
    };
    if (state.newType === "delivery") {
      if (!payload.area) { toast("اختار منطقة التوصيل."); return; }
      if (!payload.name) { toast("اكتب اسم العميل."); return; }
      if (!payload.phone) { toast("اكتب موبايل العميل."); return; }
    }
    var total = cartTotal();
    var paidValue = state.newPaid === "" || state.newPaid === null ? null : Number(state.newPaid) || 0;
    if (paidValue !== null && paidValue < total) {
      toast("المدفوع أقل من الإجمالي. ناقص " + money(total - paidValue));
      return;
    }
    $("no-confirm").disabled = true;
    api("/api/cashier/order", { body: payload })
      .then(function (data) {
        var order = data && data.order;
        if (!order) throw new Error("الطلب ماتسجلش.");
        if (paidValue !== null) {
          order.paid_amount = paidValue;
          order.change_due = paidValue - total;
        }
        // بنعلّمه كمقروء ومطبوع قبل ما الـ poll يجيبه، عشان ميطلعش تاني ولا يتطبع مرتين.
        state.seen[order.id] = Date.now();
        saveSeen();
        state.orders = [order].concat(state.orders.filter(function (row) { return row.id !== order.id; }));
        state.activeId = order.id;
        saveLastOrder(order.id);
        state.cart = [];
        state.newPaid = "";
        if ($("no-paid")) $("no-paid").value = "";
        $("no-note").value = "";
        closeNewOrder();
        render();
        sendPrint(order);
        toast("تم إنشاء الطلب #" + shortId(order.id) + " وطبعه");
      })
      .catch(function (error) {
        toast((error && error.message) || "معرفناش نعمل الطلب.");
      })
      .then(function () { $("no-confirm").disabled = !state.cart.length; });
  }

  function openLastOrder() {
    if (!state.lastOrderId) return;
    closeNewOrder();
    var found = state.orders.filter(function (row) { return row.id === state.lastOrderId; })[0];
    if (!found) { toast("آخر طلب مش في طلبات النهارده."); return; }
    state.activeId = found.id;
    render();
  }

  function bindNewOrder() {
    $("btn-new").addEventListener("click", openNewOrder);
    $("no-back").addEventListener("click", closeNewOrder);
    $("no-last").addEventListener("click", openLastOrder);
    $("no-confirm").addEventListener("click", confirmNewOrder);
    $("no-search").addEventListener("input", renderNewItems);
    $("no-area").addEventListener("change", function () { state.newArea = $("no-area").value; renderNewCart(); });
    var paidInput = $("no-paid");
    if (paidInput) {
      paidInput.addEventListener("input", function () {
        var raw = String(paidInput.value || "").trim();
        state.newPaid = raw === "" ? "" : Math.max(0, Math.round(Number(raw) || 0));
        paintChange();
      });
    }
    loadLastOrder();
  }

  function bindShell() {
    $("btn-sound").addEventListener("click", function () {
      state.settings.sound = !state.settings.sound;
      saveSettings();
      paintSettingsButtons();
      if (state.settings.sound) { unlockAudio(); beep(1); }
    });
    $("btn-settings").addEventListener("click", openSettings);
    $("btn-shift").addEventListener("click", openShift);
    var refundBtn = $("btn-refund");
    if (refundBtn) refundBtn.addEventListener("click", function () { openRefund(null); });
    $("btn-full").addEventListener("click", function () {
      if (!document.fullscreenElement) {
        if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
      } else if (document.exitFullscreen) {
        document.exitFullscreen();
      }
    });
    $("btn-logout").addEventListener("click", function () {
      api("/api/auth/logout", { body: {} })
        .catch(function () { /* ignore */ })
        .then(function () { window.location.reload(); });
    });
    $("modal").addEventListener("click", function (event) {
      if (event.target === $("modal")) closeModal();
    });
    document.addEventListener("click", unlockAudio, { once: true });
    window.addEventListener("online", poll);
  }

  function init() {
    bindLogin();
    bindShell();
    bindNewOrder();
    setPageRule();
    api("/api/auth/me")
      .then(function (data) {
        if (data && (data.role === "owner" || data.role === "admin" || data.role === "cashier")) start();
        else showLogin();
      })
      .catch(function () { showLogin(); });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
