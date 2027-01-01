/* بونتي - واجهة الطلب. البيانات بتيجي من /api/menu، ولو المنيو الحقيقي لسه
   ما اتسجلش بتظهر نسخة تجريبية مع تنبيه وزرار تأكيد مقفول. */
(function () {
  "use strict";

  var T = function (text) { return window.BONDE_I18N ? window.BONDE_I18N.t(text) : text; };
  var IS_EN = function () { return !!(window.BONDE_I18N && window.BONDE_I18N.isEnglish()); };
  // صفحة السلة لوحدها (زي تطبيقات تانية): نفس الكود بس من غير المنيو.
  var CART_PAGE = /^\/cart\/?$/.test(String(location.pathname || ""));

  var RESTAURANT_NAME = "بونتي";
  var FALLBACK_WHATSAPP = "201098421598";

  var SAMPLE_MENU = [
    { id: "pizza", label: "بيتزا", photo: "assets/HN44V63T.webp", items: [
      { id: "pizza-margherita", name: "بيتزا مارجريتا", description: "صوص طماطم وموتزاريلا", price: 130 },
      { id: "pizza-veggie", name: "بيتزا خضار", description: "فلفل، زيتون، مشروم، بصل", price: 150 },
      { id: "pizza-salami", name: "بيتزا سلامي", description: "سلامي وموتزاريلا", price: 175 },
      { id: "pizza-bbq-chicken", name: "بيتزا فراخ باربكيو", description: "فراخ مشوية وصوص باربكيو", price: 190 },
      { id: "pizza-mix-cheese", name: "بيتزا ميكس جبن", description: "موتزاريلا ورومي وشيدر", price: 170 }
    ] },
    { id: "crepe", label: "كريب", photo: "assets/crepe-savory-triangle.webp", items: [
      { id: "crepe-chocolate", name: "كريب شوكولاتة", description: "شوكولاتة سايحة", price: 95 },
      { id: "crepe-fruit", name: "كريب فراولة وموز", description: "شوكولاتة وفواكه", price: 120 },
      { id: "crepe-chicken", name: "كريب فراخ بالجبنة", description: "فراخ وصوص أبيض وموتزاريلا", price: 145 },
      { id: "crepe-beef-ranch", name: "كريب بيف رانش", description: "بيف وصوص رانش", price: 155 },
      { id: "crepe-cheese", name: "كريب مشكل جبن", description: "تلات أنواع جبن", price: 130 }
    ] },
    { id: "sandwich", label: "ساندوتش", photo: "assets/sandwich.webp", items: [
      { id: "sandwich-shawarma", name: "ساندوتش شاورما فراخ", description: "فراخ شاورما وصوص ثوم", price: 80 },
      { id: "sandwich-grilled-chicken", name: "ساندوتش فراخ مشوية", description: "فراخ مشوية وموتزاريلا وصوص أبيض", price: 85 },
      { id: "sandwich-kofta", name: "ساندوتش كفتة", description: "كفتة مشوية وطحينة", price: 90 },
      { id: "sandwich-liver", name: "ساندوتش كبدة إسكندراني", description: "كبدة وفلفل وليمون", price: 65 },
      { id: "sandwich-cheese", name: "ساندوتش جبنة رومي", description: "جبنة رومي وطماطم", price: 50 }
    ] },
    { id: "broast", label: "بروست", photo: "assets/broast.webp", items: [
      { id: "broast-quarter", name: "بروست ربع فرخة", description: "٤ قطع مقرمشة ومعاها تومية", price: 95 },
      { id: "broast-half", name: "بروست نص فرخة", description: "٨ قطع مقرمشة ومعاها تومية", price: 175 },
      { id: "broast-whole", name: "بروست فرخة كاملة", description: "١٦ قطعة مقرمشة ومعاها تومية", price: 330 },
      { id: "broast-strips", name: "بروست ستربس ٥ قطع", description: "شرائح فراخ مقرمشة", price: 110 },
      { id: "broast-meal", name: "وجبة بروست بالبطاطس", description: "ربع فرخة وبطاطس وتومية وعيش", price: 125 }
    ] }
  ];

  var HERO_BY_CATEGORY = {
    pizza: { src: "assets/HN44V63T.webp", alt: "بيتزا من مطعم بونتي مقسمة شرائح بالجبنة السايحة", label: "من فرن بونتي" },
    crepe: { src: "assets/crepe-savory-triangle.webp", alt: "كريب حادق مطبق على شكل مثلث بالفراخ والخضار والجبنة السايحة", label: "كريب بونتي" },
    sandwich: { src: "assets/sandwich.webp", alt: "ساندوتش برجر فراخ مقرمش بالخس والصوص في عيش سمسم", label: "ساندوتش بونتي" },
    broast: { src: "assets/broast.webp", alt: "قطع فراخ مقرمشة على طبق أبيض على ترابيزة خشب", label: "بروست بونتي" }
  };
  HERO_BY_CATEGORY.extras = { src: "assets/extras.webp", alt: "بطاطس مقلية مع صوصات في طبق على ترابيزة خشب", label: "إضافات بونتي" };
  var DEFAULT_HERO = HERO_BY_CATEGORY.pizza;

  var state = {
    ready: false,
    real: false,
    ordersEnabled: false,
    whatsapp: FALLBACK_WHATSAPP,
    phone: "",
    categories: SAMPLE_MENU,
    offers: [],
    restaurant: { hours: "", address: "", maps_url: "" },
    user: null,
    guest: { name: "", phone: "" },
    fulfillment: "delivery",
    address: "",
    favorites: {},
    tokenSig: "",
    orderToken: "",
    lastTap: 0,
    installPrompt: null,
    query: "",
    active: "pizza",
    cart: {},
    sizes: {},
    focus: null,
    note: "",
    areas: [],
    area: "",
    payment: "cash",
    closedReason: "",
    geoMsg: ""
  };

  function el(tag, props, children) {
    var node = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach(function (key) {
        var value = props[key];
        if (value === null || value === undefined || value === false) return;
        if (key === "className") node.className = value;
        else if (key === "text") node.textContent = value;
        else if (key === "html") node.innerHTML = value;
        else if (key.slice(0, 2) === "on") node.addEventListener(key.slice(2).toLowerCase(), value);
        else node.setAttribute(key, value === true ? "" : value);
      });
    }
    (children || []).forEach(function (child) {
      if (child === null || child === undefined || child === false) return;
      node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
    });
    return node;
  }

  function allItems() {
    var out = [];
    state.categories.forEach(function (category) {
      category.items.forEach(function (item) { out.push(item); });
    });
    return out;
  }

  function findCategory(id) {
    for (var i = 0; i < state.categories.length; i++) {
      if (state.categories[i].id === id) return state.categories[i];
    }
    return null;
  }

  function lines() {
    return allItems()
      .filter(function (item) { return item.available !== 0 && (state.cart[item.id] || 0) > 0; })
      .map(function (item) { return { item: item, qty: state.cart[item.id] }; });
  }

  function countLabel(count) {
    if (IS_EN()) return count === 1 ? "1 item in the cart" : count + " items in the cart";
    if (count === 1) return "صنف واحد في السلة";
    if (count === 2) return "صنفين في السلة";
    if (count <= 10) return count + " أصناف في السلة";
    return count + " صنف في السلة";
  }

  function money(value) {
    return IS_EN() ? value + " EGP" : value + " ج.م";
  }

  // صور حقيقية من المطعم: مش توضيحية، فمش بيتحط تحتها تنبيه «مش صورة من المطعم».
  var REAL_PHOTOS = ["pizza-section-7d7403d6", "pizza-large-7d7403d6"];

  function isStockPhoto(photo) {
    var value = String(photo || "");
    if (REAL_PHOTOS.some(function (key) { return value.indexOf(key) >= 0; })) return false;
    return value.indexOf("assets/") === 0 || value.indexOf("/assets/") === 0;
  }

  var TYPE_LABELS = { delivery: "توصيل", pickup: "استلام", dinein: "في المطعم" };

  // رقم موبايل مصري: 010 / 011 / 012 / 015 و 8 أرقام بعده.
  function egyptMobile(value) {
    var digits = String(value || "").replace(/[^0-9]/g, "");
    if (digits.indexOf("0020") === 0) digits = digits.slice(4);
    if (digits.indexOf("20") === 0 && digits.length === 12) digits = "0" + digits.slice(2);
    if (digits.length === 10 && digits.charAt(0) === "1") digits = "0" + digits;
    return /^01[0125][0-9]{8}$/.test(digits);
  }

  function phoneForDisplay(value) {
    var digits = String(value || "").replace(/[^0-9]/g, "");
    if (digits.indexOf("20") === 0 && digits.length === 12) return "0" + digits.slice(2);
    return digits;
  }

  function contactReady() {
    return !!String(state.guest.name || "").trim() && egyptMobile(state.guest.phone);
  }

  function areaList() {
    return Array.isArray(state.areas) ? state.areas : [];
  }

  function rememberArea() {
    try { localStorage.setItem("bonde.area", state.area || ""); } catch (error) { /* ignore */ }
  }

  // المنطقة اللي العميل اختارها هي اللي بتحدد الرسوم. منطقة مش في اللستة
  // معناها إن المطعم هو اللي هيحدد الرسوم.
  function currentArea() {
    var chosen = String(state.area || "");
    if (!chosen || chosen === "__other__") {
      return { name: chosen === "__other__" ? "__other__" : "", fee: 0, pending: chosen === "__other__", chosen: !!chosen };
    }
    var list = areaList();
    for (var i = 0; i < list.length; i++) {
      if (list[i] && String(list[i].name).trim() === chosen) {
        var fee = Number(list[i].fee);
        var ok = isFinite(fee) && fee >= 0 && list[i].fee !== null;
        return { name: chosen, fee: ok ? fee : 0, pending: !ok, chosen: true };
      }
    }
    return { name: chosen, fee: 0, pending: true, chosen: true };
  }

  function deliveryFee() {
    if (state.fulfillment !== "delivery") return 0;
    var info = currentArea();
    return info.pending ? 0 : info.fee;
  }

  function haversineKm(lat1, lon1, lat2, lon2) {
    var R = 6371, rad = Math.PI / 180;
    var dLat = (lat2 - lat1) * rad, dLon = (lon2 - lon1) * rad;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  // بنختار المنطقة من الموقع بس لما تكون الإجابة واضحة: جوه نطاق المنطقة
  // وأقرب بفرق واضح من اللي بعدها. لو مش واضح، العميل يختار بنفسه.
  function nearestArea(lat, lng) {
    var pts = [];
    areaList().forEach(function (area) {
      var la = Number(area.lat);
      var lo = Number(area.lng);
      if (!isFinite(la) || !isFinite(lo) || (!la && !lo)) return;
      pts.push({ area: area, km: haversineKm(la, lo, lat, lng) });
    });
    if (!pts.length) return null;
    pts.sort(function (a, b) { return a.km - b.km; });
    var first = pts[0];
    var radius = Number(first.area.radius_km);
    if (!isFinite(radius) || radius <= 0) radius = 1.2;
    if (first.km > radius) return null;
    if (pts.length > 1 && pts[1].km - first.km < 0.5) return null;
    return { area: first.area, km: Math.round(first.km * 10) / 10 };
  }

  function useMyLocation() {
    if (!navigator.geolocation) {
      state.geoMsg = "الموبايل مش بيدعم تحديد الموقع. اختار منطقتك بنفسك.";
      render();
      return;
    }
    state.geoMsg = "بنجيب موقعك...";
    render();
    navigator.geolocation.getCurrentPosition(function (position) {
      var near = nearestArea(position.coords.latitude, position.coords.longitude);
      if (!near) {
        state.geoMsg = "معرفناش نحدد منطقتك من الموقع. اختارها بنفسك من اللستة.";
        render();
        return;
      }
      if (!state.area || state.area === "__other__") state.area = near.area.name;
      state.geoMsg = "إنت أقرب لـ" + near.area.name + " (" + near.km + " كم). غيّرها لو مش صح.";
      rememberArea();
      render();
    }, function () {
      state.geoMsg = "مقدرناش نجيب موقعك. اختار المنطقة بنفسك.";
      render();
    }, { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 });
  }

  function buildOrderMessage(rows, total, note) {
    var english = IS_EN();
    var parts = [english ? "New order from " + RESTAURANT_NAME : "طلب جديد من " + RESTAURANT_NAME];
    if (state.fulfillment) {
      parts.push((english ? "Order type: " : "نوع الطلب: ") + T(TYPE_LABELS[state.fulfillment] || TYPE_LABELS.delivery));
    }
    parts.push("");
    rows.forEach(function (line) {
      parts.push(line.qty + " × " + line.item.name + " = " + line.qty * line.item.price + (english ? " EGP" : " ج.م"));
    });
    var extraFee = deliveryFee();
    if (state.fulfillment === "delivery") {
      var areaInfo = currentArea();
      if (areaInfo.name) {
        parts.push((english ? "Area: " : "المنطقة: ") + (areaInfo.name === "__other__" ? "منطقة تانية" : areaInfo.name));
      }
      var feeText = !areaInfo.chosen
        ? (english ? "according to the area" : "حسب المنطقة")
        : (areaInfo.pending ? (english ? "set by the restaurant" : "يتحدد من المطعم") : extraFee + (english ? " EGP" : " ج.م"));
      parts.push((english ? "Delivery: " : "التوصيل: ") + feeText);
    }
    parts.push("");
    parts.push((english ? "Total: " : "الإجمالي: ") + (total + extraFee) + (english ? " EGP" : " ج.م"));
    parts.push((english ? "Payment: " : "الدفع: ") + (english ? "Cash on delivery" : "كاش عند التسليم"));
    var trimmed = String(note || "").trim();
    if (trimmed) {
      parts.push("");
      parts.push((english ? "Note: " : "ملاحظة: ") + trimmed);
    }
    var who = {
      name: (state.guest && state.guest.name) || (state.user && state.user.name) || "",
      phone: (state.guest && state.guest.phone) || (state.user && state.user.phone) || ""
    };
    if (who && (who.name || who.phone || (state.fulfillment === "delivery" && state.address))) {
      parts.push("");
      if (who.name) parts.push((english ? "Name: " : "الاسم: ") + who.name);
      if (who.phone) parts.push((english ? "Mobile: " : "الموبايل: ") + who.phone);
      if (state.fulfillment === "delivery" && state.address) {
        parts.push((english ? "Address: " : "العنوان: ") + state.address);
      }
    }
    return parts.join("\n");
  }

  function sizeOf(name) {
    var text = String(name || "");
    var match = text.match(/\s*\((وسط|كبير)\)\s*$/);
    if (!match) return null;
    return { size: match[1], base: text.slice(0, match.index).trim() };
  }

  var SIZE_ORDER = ["وسط", "كبير"];

  function buildProducts(items) {
    var order = [];
    var groups = {};
    (items || []).forEach(function (item) {
      var info = sizeOf(item.name);
      var key = info ? "b:" + info.base : "i:" + item.id;
      if (!groups[key]) {
        groups[key] = { key: key, name: info ? info.base : item.name, description: item.description || "", variants: [] };
        order.push(key);
      }
      groups[key].variants.push({ size: info ? info.size : "", item: item });
      if (!groups[key].description && item.description) groups[key].description = item.description;
    });
    return order.map(function (key) {
      var product = groups[key];
      product.variants.sort(function (a, b) {
        var ai = SIZE_ORDER.indexOf(a.size);
        var bi = SIZE_ORDER.indexOf(b.size);
        return (ai < 0 ? 9 : ai) - (bi < 0 ? 9 : bi);
      });
      if (product.variants.length < 2) {
        product.name = product.variants[0].item.name;
        product.sized = false;
      } else {
        product.sized = true;
      }
      return product;
    });
  }

  function chosenVariant(product) {
    if (!product.sized) return product.variants[0];
    var want = state.sizes[product.key];
    for (var i = 0; i < product.variants.length; i++) {
      if (product.variants[i].size === want) return product.variants[i];
    }
    return product.variants[0];
  }

  function sizePicker(product, chosen) {
    return el("div", { className: "bonde-sizes", role: "group", "aria-label": "الحجم" }, product.variants.map(function (variant) {
      return el("button", {
        type: "button",
        className: "bonde-size" + (variant.size === chosen.size ? " is-on" : ""),
        "aria-pressed": variant.size === chosen.size ? "true" : "false",
        text: variant.size,
        onclick: function () {
          state.sizes[product.key] = variant.size;
          state.focus = { key: product.key, size: variant.size };
          render();
        }
      });
    }));
  }

  function productHeart(product, chosen) {
    var on = product.variants.some(function (variant) { return !!state.favorites[variant.item.id]; });
    var button = el("button", {
      type: "button",
      className: "bonde-heart" + (on ? " is-on" : ""),
      "aria-pressed": on ? "true" : "false",
      "aria-label": (on ? "شيل " + product.name + " من المفضلة" : "ضيف " + product.name + " للمفضلة"),
      text: on ? "\u2665" : "\u2661"
    });
    button.addEventListener("click", function (event) {
      event.preventDefault();
      if (on) {
        product.variants.forEach(function (variant) {
          if (state.favorites[variant.item.id]) toggleFavorite(variant.item.id);
        });
      } else {
        toggleFavorite(chosen.item.id);
      }
    });
    return button;
  }

  function productNode(product, categoryLabel) {
    if (!product || !product.variants.length) return null;
    var chosen = chosenVariant(product);
    var item = chosen.item;
    var spoken = product.name + (product.sized && chosen.size ? " " + chosen.size : "");
    var description = (product.description || "") + (categoryLabel ? (product.description ? " · " : "") + categoryLabel : "");
    var closed = item.available === 0;
    var action = closed
      ? el("span", { className: "bonde-item-closed", text: T("خلص دلوقتي") })
      : quantityControl(state.cart[item.id] || 0, spoken, function (qty) { setQty(item.id, qty); });
    return el("div", { className: "bonde-item" + (closed ? " is-closed" : "") }, [
      el("div", { className: "bonde-item-main" }, [
        el("div", { className: "bonde-item-name", text: product.name }),
        description ? el("div", { className: "bonde-item-desc", text: description }) : null,
        product.sized ? sizePicker(product, chosen) : null,
        el("div", { className: "bonde-item-price", text: money(item.price) })
      ]),
      el("div", { className: "bonde-item-action" }, [
        productHeart(product, chosen),
        action
      ])
    ]);
  }

  function copyButton(text, label) {
    var button = el("button", { type: "button", className: "file-button", text: T(label) });
    button.addEventListener("click", function () {
      var done = function () {
        button.textContent = T("اتنسخ");
        setTimeout(function () { button.textContent = label; }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, fallback);
      } else {
        fallback();
      }
      function fallback() {
        var area = el("textarea", {});
        area.value = text;
        area.setAttribute("readonly", "");
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        try { document.execCommand("copy"); done(); } catch (error) { /* ignore */ }
        document.body.removeChild(area);
      }
    });
    return button;
  }

  function openPhoto(src, alt) {
    var overlay = el("div", { className: "bonde-viewer" }, [
      el("img", { src: src, alt: alt }),
      el("button", { type: "button", className: "bonde-viewer-close", text: "إغلاق", "aria-label": "إغلاق الصورة" })
    ]);
    var close = function () {
      overlay.remove();
      document.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = "";
    };
    var onKey = function (event) { if (event.key === "Escape") close(); };
    overlay.addEventListener("click", close);
    document.addEventListener("keydown", onKey);
    document.documentElement.style.overflow = "hidden";
    document.body.appendChild(overlay);
  }

  function heartButton(item) {
    var on = !!state.favorites[item.id];
    var button = el("button", {
      type: "button",
      className: "bonde-heart" + (on ? " is-on" : ""),
      "aria-pressed": on ? "true" : "false",
      "aria-label": (on ? "شيل " + item.name + " من المفضلة" : "ضيف " + item.name + " للمفضلة"),
      text: on ? "♥" : "♡"
    });
    button.addEventListener("click", function (event) {
      event.preventDefault();
      toggleFavorite(item.id);
    });
    return button;
  }

  function saveFavoritesLocal() {
    try { localStorage.setItem("bonde.favorites", JSON.stringify(Object.keys(state.favorites))); } catch (error) { /* ignore */ }
  }

  function loadFavoritesLocal() {
    try {
      var raw = localStorage.getItem("bonde.favorites");
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      return [];
    }
  }

  var favPending = {};

  function favNotice(text) {
    var node = document.getElementById("bonde-fav-notice");
    if (!node) {
      node = document.createElement("div");
      node.id = "bonde-fav-notice";
      node.className = "bonde-toast";
      node.setAttribute("role", "status");
      document.body.appendChild(node);
    }
    node.textContent = text;
    node.hidden = false;
    clearTimeout(favNotice.timer);
    favNotice.timer = setTimeout(function () { node.hidden = true; }, 7000);
  }

  function saveFavorite(id, on, quiet) {
    return fetch("/api/favorites", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json", "x-bonde": "1", accept: "application/json" },
      body: JSON.stringify({ item_id: id, on: on })
    }).then(function (response) {
      if (!response.ok) throw new Error("save failed");
      delete favPending[id];
      return true;
    }).catch(function () {
      if (on) favPending[id] = true;
      else delete favPending[id];
      if (!quiet) favNotice("المفضلة اتحفظت على جهازك، وهتتزامن لوحدها لما النت يرجع.");
      return false;
    });
  }

  function retryFavorites() {
    if (!state.user) return;
    Object.keys(favPending).forEach(function (id) {
      if (!state.favorites[id]) { delete favPending[id]; return; }
      saveFavorite(id, true, true);
    });
  }

  window.addEventListener("online", retryFavorites);
  setInterval(retryFavorites, 60000);

  function toggleFavorite(id) {
    var on = !state.favorites[id];
    if (on) state.favorites[id] = true;
    else delete state.favorites[id];
    saveFavoritesLocal();
    render();
    if (state.user) saveFavorite(id, on, false);
  }

  function loadFavorites() {
    var local = loadFavoritesLocal();
    local.forEach(function (id) { state.favorites[id] = true; });
    if (!state.user) return;
    fetch("/api/favorites", { credentials: "same-origin", headers: { accept: "application/json" } })
      .then(function (response) { return response.ok ? response.json() : null; })
      .then(function (data) {
        if (!data || !Array.isArray(data.ids)) return;
        data.ids.forEach(function (id) { state.favorites[id] = true; });
        var remote = {};
        data.ids.forEach(function (id) { remote[id] = true; });
        local.forEach(function (id) {
          if (remote[id]) return;
          saveFavorite(id, true, true);
        });
        saveFavoritesLocal();
        render();
      })
      .catch(function () {});
  }

  function quantityControl(qty, name, onChange) {
    if (!qty) {
      return el("button", {
        type: "button", className: "bonde-add", "aria-label": "أضف " + name, text: T("أضف"),
        onclick: function () { onChange(1); }
      });
    }
    return el("div", { className: "bonde-stepper" }, [
      el("button", { type: "button", className: "bonde-step", "aria-label": "قلل " + name, text: "−", onclick: function () { onChange(qty - 1); } }),
      el("span", { className: "bonde-qty", "aria-live": "polite", text: String(qty) }),
      el("button", { type: "button", className: "bonde-step", "aria-label": "زود " + name, text: "+", onclick: function () { onChange(qty + 1); } })
    ]);
  }

  function setQty(id, qty) {
    var clamped = Math.max(0, Math.min(20, qty));
    if (clamped === 0) delete state.cart[id];
    else state.cart[id] = clamped;
    saveCart();
    render();
  }

  function saveCart() {
    try { localStorage.setItem("bonde.cart", JSON.stringify(state.cart)); } catch (error) { /* ignore */ }
  }

  function loadGuest() {
    try {
      var savedAddress = localStorage.getItem("bonde.address");
      if (savedAddress) state.address = savedAddress;
      var raw = localStorage.getItem("bonde.guest");
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        state.guest = { name: String(parsed.name || ""), phone: String(parsed.phone || "") };
      }
    } catch (error) { /* ignore */ }
  }

  function loadCart() {
    try {
      var raw = localStorage.getItem("bonde.cart");
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") state.cart = parsed;
    } catch (error) { /* ignore */ }
  }

  // 201108495488 -> 01108495488 عشان الرقم يظهر بالشكل اللي الناس بتعرفه
  function localPhone(value) {
    var digits = String(value || "").replace(/[^0-9]/g, "");
    if (digits.indexOf("0020") === 0) digits = digits.slice(2);
    if (digits.indexOf("20") === 0 && digits.length === 12) digits = "0" + digits.slice(2);
    return digits;
  }

  function headerPhone() {
    var raw = String(state.phone || "").replace(/[^0-9]/g, "");
    if (!raw) return null;
    var shown = localPhone(raw);
    var intl = raw.indexOf("00") === 0 ? raw.slice(2) : raw;
    return el("a", {
      className: "file-phone",
      href: "tel:+" + intl,
      "aria-label": T("اتصل بالمطعم") + " " + shown
    }, [
      el("span", { className: "file-phone-label", text: T("اتصل بالمطعم") }),
      el("span", { className: "file-phone-num", dir: "ltr", text: shown })
    ]);
  }

  function cartCountNow() {
    var total = 0;
    lines().forEach(function (line) { total += line.qty; });
    return total;
  }


  function header() {
    var inCart = cartCountNow();
    return el("header", { className: "file-header" }, [
      el("div", { className: "bonde-head-actions" }, [
        el("a", { className: "bonde-head-btn", href: "/account", text: T("طلباتي") }),
        CART_PAGE
          ? el("a", { className: "bonde-head-btn", href: "/", text: T("رجوع للمنيو") })
          : el("a", {
            className: "bonde-head-btn is-cart",
            href: "/cart",
            "aria-label": T("السلة") + (inCart ? " — " + countLabel(inCart) : ""),
            html: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="M2.5 4h2.3l1 2.3M6.4 6.9h14.2l-1.7 8.6a2 2 0 0 1-2 1.6H9.2a2 2 0 0 1-2-1.6L5.6 8.3" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><circle cx="10" cy="20.2" r="1.5" fill="currentColor"/><circle cx="17" cy="20.2" r="1.5" fill="currentColor"/></svg>'
              + '<span class="bonde-head-badge' + (inCart ? '' : ' is-empty') + '">' + inCart + '</span>'
          })
      ]),
      el("h1", { className: "file-title", text: RESTAURANT_NAME }),
      el("p", { className: "file-fact", text: T("بيتزا · كريب · ساندوتش · حواوشي · بروست") }),
      headerPhone(),
      CART_PAGE ? null : el("p", { className: "file-intro", text: T("اختار من المنيو، والسلة بتحسب الإجمالي لوحدها، وأول ما تأكد الطلب بيتجهز جاهز للإرسال على واتساب المطعم.") })
    ]);
  }

  function restaurantCard() {
    var info = state.restaurant || {};
    if (!info.hours && !info.address) return null;
    var rows = [];
    if (info.hours) {
      rows.push(el("div", { className: "bonde-restaurant-row" }, [
        el("span", { className: "bonde-restaurant-key", text: T("مواعيد العمل") }),
        el("span", { text: info.hours })
      ]));
    }
    if (info.address) {
      rows.push(el("div", { className: "bonde-restaurant-row" }, [
        el("span", { className: "bonde-restaurant-key", text: T("العنوان") }),
        el("span", { text: info.address })
      ]));
    }
    if (info.maps_url) {
      rows.push(el("a", {
        className: "bonde-restaurant-link",
        href: info.maps_url,
        target: "_blank",
        rel: "noopener noreferrer",
        text: "الاتجاهات على الخريطة"
      }));
    }
    return el("div", { className: "bonde-restaurant" }, rows);
  }

  function offersBlock() {
    if (!state.offers || !state.offers.length) return null;
    return el("div", { className: "bonde-offers" }, state.offers.map(function (offer) {
      return el("div", { className: "bonde-offer", "data-kind": offer.kind || "headline" }, [
        el("div", { className: "bonde-offer-head" }, [
          el("span", { className: "bonde-offer-title", text: offer.title }),
          offer.price ? el("span", { className: "bonde-offer-price", text: money(offer.price) }) : null
        ]),
        offer.body ? el("div", { className: "bonde-offer-body", text: offer.body }) : null,
        offer.old_price ? el("div", { className: "bonde-offer-was", text: "بدل " + money(offer.old_price) }) : null
      ]);
    }));
  }

  function heroPhoto(category, fallback) {
    var focus = state.focus;
    if (!focus || !focus.key) return fallback;
    var products = (category && (category.products || buildProducts(category.items || []))) || [];
    for (var i = 0; i < products.length; i++) {
      var product = products[i];
      if (product.key !== focus.key) continue;
      if (!product.sized) return fallback;
      for (var j = 0; j < product.variants.length; j++) {
        var variant = product.variants[j];
        if (variant.size === focus.size && variant.item.photo) return variant.item.photo;
      }
      return fallback;
    }
    return fallback;
  }

  // صورة القسم: لو فيه صورة تانية، الاتنين في نفس الفريم بيتسحبوا يمين وشمال
  // مع نقطتين تحت. لو مفيش، الفريم زي ما هو بصورة واحدة.
  function heroSwipe(first, second, alt, label) {
    var all = [first, second];
    var slides = all.map(function (src, index) {
      return el("button", {
        type: "button",
        className: "file-photo-zoom bonde-hero-slide",
        "aria-label": alt + "، صورة " + (index + 1) + " من " + all.length,
        onclick: function () { openPhoto(src, alt); }
      }, [el("img", { src: src, alt: alt, loading: index === 0 ? "eager" : "lazy", decoding: "async", width: "900", height: "600" })]);
    });
    var track = el("div", { className: "bonde-hero-track", "data-count": String(all.length) }, slides);
    var dots = all.map(function (_, index) {
      var dot = el("button", {
        type: "button",
        className: "bonde-hero-dot",
        "aria-label": "صورة " + (index + 1) + " من " + all.length,
        "aria-selected": index === 0 ? "true" : "false"
      });
      dot.addEventListener("click", function () {
        slides[index].scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
      });
      return dot;
    });
    function sync() {
      var trackBox = track.getBoundingClientRect();
      var center = trackBox.left + trackBox.width / 2;
      var best = 0;
      var bestGap = Infinity;
      slides.forEach(function (slide, index) {
        var box = slide.getBoundingClientRect();
        var gap = Math.abs(box.left + box.width / 2 - center);
        if (gap < bestGap) { bestGap = gap; best = index; }
      });
      dots.forEach(function (dot, index) {
        dot.setAttribute("aria-selected", index === best ? "true" : "false");
      });
    }
    track.addEventListener("scroll", function () { window.requestAnimationFrame(sync); }, { passive: true });
    return el("div", { className: "bonde-hero", "data-category": state.active }, [
      el("div", { className: "file-photos is-swipe", role: "region", "aria-label": label }, [
        track,
        el("div", { className: "bonde-hero-dots", role: "tablist", "aria-label": "صور القسم" }, dots)
      ])
    ]);
  }

  // سكيلتون بدل الشاشة الفاضية لحد ما المنيو يوصل.
  function skeletonCard(index) {
    return el("article", { className: "bonde-item bonde-skel", "aria-hidden": "true", style: "animation-delay:" + (index * 90) + "ms" }, [
      el("div", { className: "bonde-skel-line w60" }),
      el("div", { className: "bonde-skel-line w40" }),
      el("div", { className: "bonde-skel-pill" })
    ]);
  }

  function menuSection() {
    var category = findCategory(state.active) || state.categories[0];
    var hero = HERO_BY_CATEGORY[state.active] || DEFAULT_HERO;
    var defaultPhoto = (category && category.photo) || hero.src;
    var photo = heroPhoto(category, defaultPhoto);
    var sizeLabel = (state.focus && state.focus.size === "كبير") ? "الكبير" : "الصغير";
    var heroAlt = photo === defaultPhoto
      ? hero.alt
      : (isStockPhoto(photo) ? "صورة توضيحية للصنف بالمقاس " + sizeLabel : "صورة الصنف بالمقاس " + sizeLabel);
    var items = category ? (category.products || buildProducts(category.items || [])) : [];
    var rows = lines();
    var count = rows.reduce(function (sum, line) { return sum + line.qty; }, 0);
    var total = rows.reduce(function (sum, line) { return sum + line.qty * line.item.price; }, 0);

    var banner = null;
    if (!state.real) {
      banner = el("aside", { className: "file-callout file-bar", "data-tone": "warning" }, [
        el("span", { className: "file-strong", text: T("نسخة تحت التجهيز") }),
        el("span", {}, [el("div", { className: "file-text" }, [
          el("p", { className: "file-p", text: T("الأصناف والأسعار اللي تحت تجريبية، فزرار التأكيد مقفول لحد ما المنيو الحقيقي يتسجل.") })
        ])])
      ]);
    }

    if (state.real && !state.ordersEnabled) {
      banner = el("aside", { className: "file-callout file-bar", "data-tone": "warning" }, [
        el("span", { className: "file-strong", text: T("الطلبات مقفولة دلوقتي") }),
        el("span", {}, [el("div", { className: "file-text" }, [
          el("p", { className: "file-p", text: state.closedReason === "auto"
            ? T("المطعم بيقفل الطلبات من السبت ٣ الفجر لحد الأحد ١٢ الضهر. تقدر تتفرج على المنيو والأسعار وتطلب بعد كده.")
            : T("المطعم قافل استقبال الطلبات دلوقتي. المنيو والأسعار شغالين عادي.") })
        ])])
      ]);
    }

    var searchInput = el("input", {
      className: "bonde-input bonde-search",
      type: "search",
      placeholder: T("دوّر على صنف…"),
      "aria-label": "بحث في المنيو",
      value: state.query
    });
    searchInput.addEventListener("input", function () {
      state.query = searchInput.value;
      render();
      var again = document.querySelector(".bonde-search");
      if (again) {
        again.focus();
        try { again.setSelectionRange(state.query.length, state.query.length); } catch (error) { /* ignore */ }
      }
    });

    var query = String(state.query || "").trim().toLowerCase();
    if (query) {
      var matches = [];
      state.categories.forEach(function (category) {
        (category.products || buildProducts(category.items || [])).forEach(function (product) {
          var haystack = (product.name + " " + (product.description || "")).toLowerCase();
          if (haystack.indexOf(query) >= 0) matches.push({ product: product, category: category });
        });
      });
      var results = matches.map(function (row) {
        return productNode(row.product, row.category.label);
      }).filter(Boolean);
      if (!results.length) {
        results.push(el("div", { className: "file-text" }, [el("p", { className: "file-p", text: T("مفيش صنف بالاسم ده. جرب كلمة تانية.") })]));
      }
      return el("section", { className: "file-group", "aria-labelledby": "menu-heading" }, [
        el("h2", { className: "file-group-heading", id: "menu-heading", text: T("المنيو") }),
        banner,
        offersBlock(),
        searchInput,
        el("div", { className: "bonde-items" }, results),
        count > 0 ? el("div", { className: "bonde-cartbar" }, [
          el("span", { className: "bonde-cartbar-count", text: countLabel(count) }),
          el("span", { className: "bonde-cartbar-total", text: "الإجمالي " + money(total) })
        ]) : null
      ]);
    }

    var tabs = el("div", { className: "bonde-tabs", dir: "rtl" }, state.categories.map(function (item) {
      return el("button", {
        type: "button",
        className: "bonde-tab",
        "aria-pressed": item.id === state.active ? "true" : "false",
        text: item.label,
        onclick: function () { state.active = item.id; state.focus = null; render(); }
      });
    }));

    var secondPhoto = (category && category.photo2 && photo === defaultPhoto && category.photo2 !== photo)
      ? category.photo2
      : "";
    var heroNode = secondPhoto
      ? heroSwipe(photo, secondPhoto, heroAlt, hero.label)
      : el("div", { className: "bonde-hero", "data-category": state.active }, [
        el("div", {
          className: "file-photos is-single",
          "data-layout": "grid",
          role: "region",
          "aria-label": hero.label
        }, [
          el("button", {
            type: "button", className: "file-photo-zoom", "aria-label": heroAlt + "، ملء الشاشة",
            onclick: function () { openPhoto(photo, heroAlt); }
          }, [el("img", { src: photo, alt: heroAlt, loading: "lazy", decoding: "async", width: "900", height: "600" })])
        ])
      ]);

    var itemNodes = items.map(function (product) {
      return productNode(product);
    }).filter(Boolean);
    if (!itemNodes.length) {
      if (!state.ready) {
        for (var sk = 0; sk < 6; sk += 1) itemNodes.push(skeletonCard(sk));
      } else {
        itemNodes.push(el("div", { className: "file-text" }, [el("p", { className: "file-p", text: "مفيش أصناف في القسم ده لسه." })]));
      }
    }

    var children = [
      el("h2", { className: "file-group-heading", id: "menu-heading", text: T("المنيو") }),
      banner,
      offersBlock(),
      searchInput,
      tabs,
      heroNode,
      isStockPhoto(photo) ? el("p", { className: "file-caption", text: T("صورة توضيحية للأكل، مش صورة من المطعم.") }) : null,      el("div", { className: "bonde-items" }, itemNodes),
      count > 0 ? el("div", { className: "bonde-cartbar" }, [
        el("span", { className: "bonde-cartbar-count", text: countLabel(count) }),
        el("span", { className: "bonde-cartbar-total", text: "الإجمالي " + money(total) })
      ]) : null
    ];
    return el("section", { className: "file-group", "aria-labelledby": "menu-heading" }, children);
  }

  function orderSection() {
    var rows = lines();
    var count = rows.reduce(function (sum, line) { return sum + line.qty; }, 0);
    var total = rows.reduce(function (sum, line) { return sum + line.qty * line.item.price; }, 0);
    var message = buildOrderMessage(rows, total, state.note);
    var locked = !state.real || !state.ordersEnabled;
    var needsArea = state.fulfillment === "delivery" && areaList().length > 0 && !state.area;
    var needsContact = state.fulfillment === "delivery" && !contactReady();
    var canSend = !locked && count > 0 && !needsArea && !needsContact;

    var body;
    if (!count) {
      body = el("div", { className: "file-text" }, [
        el("p", { className: "file-p", text: T("السلة فاضية. اختار صنف من المنيو فوق، وهتلاقي طلبك هنا.") })
      ]);
    } else {
      var cartLines = rows.map(function (line) {
        return el("div", { className: "bonde-line" }, [
          el("div", { className: "bonde-line-main" }, [
            el("div", { className: "bonde-line-name", text: line.item.name }),
            el("div", { className: "bonde-line-unit", text: money(line.item.price) + " للواحد" })
          ]),
          quantityControl(line.qty, line.item.name, function (qty) { setQty(line.item.id, qty); }),
          el("div", { className: "bonde-line-total", text: money(line.qty * line.item.price) })
        ]);
      });
      if (state.fulfillment === "delivery" && areaList().length) {
        var feeInfo = currentArea();
        cartLines.push(el("div", { className: "bonde-line bonde-line-fee" }, [
          el("div", { className: "bonde-line-main" }, [
            el("div", { className: "bonde-line-name", text: T("التوصيل") + (feeInfo.name && feeInfo.name !== "__other__" ? " · " + feeInfo.name : "") }),
            feeInfo.pending ? el("div", { className: "bonde-line-unit", text: T("الرسوم يحددها المطعم") }) : null
          ]),
          el("div", { className: "bonde-line-total", text: feeInfo.chosen ? (feeInfo.pending ? "—" : money(feeInfo.fee)) : T("اختار المنطقة") })
        ]));
      }
      cartLines.push(el("div", { className: "bonde-total" }, [
        el("span", { text: T("الإجمالي") + (deliveryFee() ? T(" شامل التوصيل") : "") }),
        el("span", { text: money(total + deliveryFee()) })
      ]));

      var noteInput = el("textarea", {
        id: "bonde-note",
        className: "bonde-note",
        placeholder: T("مثال: من غير بصل، والطلب سفري"),
        rows: "3"
      });
      noteInput.value = state.note;
      noteInput.addEventListener("input", function () { state.note = noteInput.value; refreshMessage(); });

      var messageNode = el("pre", { className: "bonde-message", id: "bonde-message", text: message });

      var details = null;
      if (state.real && state.ordersEnabled) {
        var typeChips = el("div", { className: "bonde-chipbar", role: "group", "aria-label": "نوع الطلب" },
          ["delivery", "pickup", "dinein"].map(function (value) {
            return el("button", {
              type: "button",
              className: "bonde-chip",
              "aria-pressed": state.fulfillment === value ? "true" : "false",
              text: T(TYPE_LABELS[value]),
              onclick: function () { state.fulfillment = value; render(); }
            });
          }));

        var fields = [el("div", {}, [
          el("span", { className: "bonde-field-label", text: T("نوع الطلب") }),
          typeChips
        ])];

        var nameInput = el("input", { className: "bonde-input", id: "bonde-name", type: "text", autocomplete: "name", placeholder: T("اسمك"), value: state.guest.name });
        var phoneInput = el("input", { className: "bonde-input", id: "bonde-phone", type: "tel", inputmode: "tel", autocomplete: "tel", placeholder: "01xxxxxxxxx", value: state.guest.phone });
        var remember = function () {
          state.guest.name = nameInput.value.trim();
          state.guest.phone = phoneInput.value.trim();
          try { localStorage.setItem("bonde.guest", JSON.stringify(state.guest)); } catch (error) { /* ignore */ }
          refreshMessage();
          syncContact();
        };
        nameInput.addEventListener("input", remember);
        phoneInput.addEventListener("input", remember);
        var phoneTyped = String(state.guest.phone || "").trim();
        var phoneOk = egyptMobile(phoneTyped);
        var phoneHintNode = el("span", { className: "bonde-field-hint", "data-tone": "error", text: T("رقم الموبايل لازم يبدأ بـ010 أو 011 أو 012 أو 015 ويكون 11 رقم.") });
        if (!phoneTyped || phoneOk) phoneHintNode.style.display = "none";
        fields.push(el("div", { className: "bonde-field" }, [
          el("label", { className: "bonde-field-label", for: "bonde-name", text: T("اسمك ورقم موبايلك") }),
          nameInput,
          phoneInput,
          el("span", { className: "bonde-field-hint", text: state.fulfillment === "delivery"
            ? T("مطلوب للتوصيل: المطعم بيتصل بيك على الرقم ده لو محتاج يتأكد من الطلب.")
            : T("اختياري، بس بيسهل على المطعم يكلمك.") }),
          phoneHintNode
        ]));

        if (state.fulfillment === "delivery" && areaList().length) {
          var areaChips = el("div", { className: "bonde-chipbar", role: "group", "aria-label": "منطقة التوصيل" }, areaList().map(function (area) {
            return el("button", {
              type: "button",
              className: "bonde-chip",
              "aria-pressed": state.area === area.name ? "true" : "false",
              text: area.name + (area.fee === null || area.fee === undefined ? "" : " · " + money(area.fee)),
              onclick: function () { state.area = area.name; state.geoMsg = ""; rememberArea(); render(); }
            });
          }));
          areaChips.appendChild(el("button", {
            type: "button",
            className: "bonde-chip",
            "aria-pressed": state.area === "__other__" ? "true" : "false",
            text: T("منطقة تانية"),
            onclick: function () { state.area = "__other__"; state.geoMsg = ""; rememberArea(); render(); }
          }));
          var geoBtn = el("button", { type: "button", className: "bonde-btn is-small bonde-geo-btn", text: T("حدد موقعي") });
          geoBtn.addEventListener("click", useMyLocation);
          fields.push(el("div", { className: "bonde-field" }, [
            el("label", { className: "bonde-field-label", text: T("منطقة التوصيل") }),
            areaChips,
            geoBtn,
            state.geoMsg ? el("span", { className: "bonde-field-hint", text: state.geoMsg }) : null,
            el("span", { className: "bonde-field-hint", text: T("الرسوم حسب المنطقة. لو منطقتك مش في اللستة، المطعم بيحددها معاك.") })
          ]));
        }

        if (state.fulfillment === "delivery") {
          var addressInput = el("input", { className: "bonde-input", type: "text", autocomplete: "street-address", placeholder: T("اسم الشارع ورقم العمارة والدور"), value: state.address });
          addressInput.addEventListener("input", function () {
            state.address = addressInput.value.trim();
            try { localStorage.setItem("bonde.address", state.address); } catch (error) { /* ignore */ }
            refreshMessage();
          });
          fields.push(el("div", { className: "bonde-field" }, [
            el("label", { className: "bonde-field-label", text: T("عنوان التوصيل") }),
            addressInput,
            el("span", { className: "bonde-field-hint", text: T("اكتب العنوان بالتفصيل عشان الطلب يوصلك بسرعة.") })
          ]));
        }

        var payments = [["cash", T("كاش عند التسليم")]];
        var payChips = el("div", { className: "bonde-chipbar", role: "group", "aria-label": "طريقة الدفع" }, payments.map(function (pair) {
          return el("button", {
            type: "button",
            className: "bonde-chip",
            "aria-pressed": state.payment === pair[0] ? "true" : "false",
            text: pair[1],
            onclick: function () { state.payment = pair[0]; render(); }
          });
        }));
        fields.push(el("div", { className: "bonde-field" }, [
          el("label", { className: "bonde-field-label", text: T("الدفع") }),
          payChips,
          el("span", { className: "bonde-field-hint", text: T("الدفع كاش للمندوب لما الطلب يوصلك.") })
        ]));

        details = el("div", { className: "bonde-form" }, fields);
      }

      body = el("div", { className: "bonde-order" }, [
        el("div", { className: "bonde-cart" }, cartLines),
        details,
        el("div", { className: "bonde-field" }, [
          el("label", { className: "bonde-field-label", htmlFor: "bonde-note", text: T("ملاحظة للمطعم (اختياري)") }),
          noteInput,
          el("span", { className: "bonde-field-hint", text: T("أي تفاصيل تحب صاحب المطعم يعرفها قبل ما يجهز الطلب.") })
        ]),
        el("div", { className: "bonde-field" }, [
          el("span", { className: "bonde-field-label", text: T("الرسالة اللي هتتبعت") }),
          messageNode,
          el("div", { className: "bonde-message-actions" }, [copyButton(message, "انسخ نص الطلب")])
        ])
      ]);
    }

    var hint = locked
      ? "زرار التأكيد هيفتح أول ما المنيو الحقيقي والأسعار يتسجلوا."
      : count === 0
        ? "اختار صنف الأول عشان يتجهز الطلب."
        : needsContact
          ? "اكتب اسمك ورقم موبايلك صح عشان الطلب يوصلك."
          : needsArea
            ? "اختار منطقة التوصيل الأول عشان نحسب الرسوم."
            : "هيفتح واتساب ومعاه الطلب مكتوب، وانت اللي بتبعت الرسالة.";

    var confirm;
    if (canSend) {
      confirm = el("a", {
        className: "bonde-confirm",
        href: "https://wa.me/" + state.whatsapp + "?text=" + encodeURIComponent(message),
        target: "_blank",
        rel: "noopener noreferrer",
        text: T("تأكيد الطلب")
      });
      confirm.addEventListener("click", function (event) {
        if (state.fulfillment === "delivery" && !contactReady()) {
          event.preventDefault();
          render();
          return;
        }
        var now = Date.now();
        if (now - state.lastTap < 2000) {
          event.preventDefault();
          return;
        }
        state.lastTap = now;
        event.preventDefault();
        var base = "https://wa.me/" + state.whatsapp + "?text=" + encodeURIComponent(message);
        var label = confirm.textContent;
        confirm.textContent = "بيتحفظ الطلب...";
        var timeout = new Promise(function (resolve) { setTimeout(function () { resolve(null); }, 3000); });
        Promise.race([saveOrder(rows, state.note), timeout]).then(function (data) {
          var target = base;
          if (data && data.id) {
            target = base + encodeURIComponent("\n\nرقم الطلب: " + String(data.id).slice(-6).toUpperCase());
          }
          window.location.href = target;
          setTimeout(function () { confirm.textContent = label; }, 800);
        }).catch(function () {
          window.location.href = base;
        });
      });
    } else {
      confirm = el("button", { type: "button", className: "bonde-confirm", disabled: true, text: T("تأكيد الطلب") });
    }

    // تحديث فوري لتنبيه الرقم وحالة زرار التأكيد وانت بتكتب، من غير إعادة رسم الصفحة.
    function syncContact() {
      var typed = String(state.guest.phone || "").trim();
      var valid = egyptMobile(typed);
      phoneHintNode.style.display = (typed && !valid) ? "" : "none";
      var needsAreaNow = state.fulfillment === "delivery" && areaList().length > 0 && !state.area;
      var needsContactNow = state.fulfillment === "delivery" && !contactReady();
      var countNow = rows.reduce(function (sum, line) { return sum + line.qty; }, 0);
      var ready = !locked && countNow > 0 && !needsAreaNow && !needsContactNow;
      if (confirm) {
        if (confirm.tagName === "BUTTON") confirm.disabled = !ready;
        else if (ready) confirm.classList.remove("is-off");
        else confirm.classList.add("is-off");
      }
      if (hintNode) {
        hintNode.textContent = T(ready
          ? "هيفتح واتساب ومعاه الطلب مكتوب، وانت اللي بتبعت الرسالة."
          : needsContactNow
            ? "اكتب اسمك ورقم موبايلك صح عشان الطلب يوصلك."
            : needsAreaNow
              ? "اختار منطقة التوصيل الأول عشان نحسب الرسوم."
              : hint);
      }
    }

    var hintNode = el("span", { className: "bonde-confirm-hint", text: T(hint) });

    return el("section", { className: "file-group", id: "cart-section", "aria-labelledby": "order-heading" }, [
      el("h2", { className: "file-group-heading", id: "order-heading" }, [
        T("طلبك"),
        count > 0 ? el("span", { className: "bonde-badge", text: String(count) }) : null
      ]),
      body,
      confirm,
      hintNode,
      state.user
        ? el("span", { className: "bonde-confirm-hint", text: "طلبك بيتحفظ في حسابك كمان، وتلاقيه في \"طلباتي\"." })
        : el("span", { className: "bonde-confirm-hint" }, [
          T("لو عايز طلبك يتحفظ في حسابك، "),
          el("a", { className: "file-link", href: "/account", text: T("اعمل حساب أو سجل الدخول") }),
          "."
        ])
    ]);
  }

  function cartSignature(rows) {
    return rows.map(function (line) { return line.item.id + "x" + line.qty; }).join("|")
      + "|" + state.fulfillment + "|" + String(state.note || "").trim();
  }

  function newOrderToken() {
    return "ct_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 10);
  }

  function saveOrder(rows, note) {
    if (!rows.length) return Promise.resolve(null);
    var signature = cartSignature(rows);
    if (signature !== state.tokenSig || !state.orderToken) {
      state.tokenSig = signature;
      state.orderToken = newOrderToken();
    }
    var payload = {
      items: rows.map(function (line) { return { id: line.item.id, qty: line.qty }; }),
      note: note || ""
    };
    payload.name = state.guest.name;
    payload.phone = state.guest.phone;
    payload.fulfillment = state.fulfillment;
    payload.address = state.address;
    payload.payment = state.payment;
    payload.area = state.fulfillment === "delivery"
      ? (state.area === "__other__" ? "منطقة تانية" : state.area)
      : "";
    payload.client_token = state.orderToken;
    return fetch("/api/orders", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json", "x-bonde": "1", accept: "application/json" },
      body: JSON.stringify(payload)
    })
      .then(function (response) { return response.ok ? response.json() : null; })
      .catch(function () { return null; });
  }

  function refreshMessage() {
    var rows = lines();
    var total = rows.reduce(function (sum, line) { return sum + line.qty * line.item.price; }, 0);
    var node = document.getElementById("bonde-message");
    if (node) node.textContent = buildOrderMessage(rows, total, state.note);
  }

  function languageToggle() {
    var english = IS_EN();
    var button = el("button", {
      type: "button",
      className: "file-link bonde-lang",
      text: english ? "عربي" : "English"
    });
    button.addEventListener("click", function () {
      window.BONDE_I18N.toggle();
      window.location.reload();
    });
    return button;
  }

  function closeSeal() {
    var modal = document.getElementById("bonde-seal-modal");
    if (!modal) return;
    modal.classList.remove("is-on");
    document.body.classList.remove("bonde-seal-open");
    setTimeout(function () { if (modal.parentNode) modal.parentNode.removeChild(modal); }, 180);
  }

  function openSeal() {
    if (document.getElementById("bonde-seal-modal")) return;
    var modal = el("div", { className: "bonde-seal-modal", id: "bonde-seal-modal" }, [
      el("button", { type: "button", className: "bonde-seal-close", "aria-label": "قفل", text: "×" }),
      el("img", { src: "assets/seal-lockup.webp", alt: "ابو عطالله للتصميم", loading: "lazy" })
    ]);
    modal.addEventListener("click", function (event) {
      if (event.target === modal || (event.target.className || "").indexOf("bonde-seal-close") >= 0) closeSeal();
    });
    document.body.appendChild(modal);
    document.body.classList.add("bonde-seal-open");
    requestAnimationFrame(function () { modal.classList.add("is-on"); });
  }

  function creditLine() {
    var seal = el("button", { type: "button", className: "bonde-seal-btn", "aria-label": "شعار ابو عطالله للتصميم" }, [
      el("img", { src: "assets/seal.png", alt: "", width: "28", height: "28", loading: "lazy" })
    ]);
    seal.addEventListener("click", openSeal);
    return el("div", { className: "bonde-credit" }, [
      seal,
      el("span", { className: "bonde-credit-txt" }, [
        T("إنشاء ابو عطالله") + " - ",
        el("a", { className: "file-link", href: "tel:01018776494", text: "01018776494" })
      ])
    ]);
  }

  function footer() {
    return el("footer", { className: "file-closing" }, [
      creditLine(),
      el("div", { className: "bonde-footer-links" }, [
        el("a", { className: "file-link", href: "/account", text: T("طلباتي وحسابي") }),
        el("a", { className: "file-link", href: "/install", text: T("ثبّت التطبيق") }),
        languageToggle()
      ])
    ]);
  }

  function render() {
    var root = document.getElementById("root");
    if (!root) return;
    var active = document.activeElement;
    var focusId = active && active.id ? active.id : null;
    var caret = focusId && active.selectionStart != null ? active.selectionStart : null;

    root.innerHTML = "";
    var page = [el("div", { className: "bonde-flag", "aria-hidden": "true" }), header()];
    if (CART_PAGE) {
      page.push(el("h2", { className: "file-group-heading", text: T("السلة") }));
      page.push(orderSection());
    } else {
      page.push(el("div", { className: "bonde-logo-wrap" }, [
        el("img", { className: "bonde-logo", src: "assets/LT6HM2BD.webp", alt: "شعار رستورانتي بونتي", decoding: "async", width: "581", height: "385", onerror: function () { this.src = "assets/LT6HM2BD.png"; } })
      ]));
      page.push(restaurantCard(), menuSection(), orderSection(), installHint());
    }
    page.push(footer());
    root.appendChild(el("main", { className: "file-card", dir: IS_EN() ? "ltr" : "rtl", lang: IS_EN() ? "en" : "ar", "data-width": "fluid" }, page));

    document.body.classList.toggle("bonde-has-install", !!root.querySelector(".bonde-install"));

    if (focusId) {
      var again = document.getElementById(focusId);
      if (again && again.focus) {
        again.focus();
        if (caret != null && again.setSelectionRange) {
          try { again.setSelectionRange(caret, caret); } catch (error) { /* ignore */ }
        }
      }
    }
  }

  function applyData(data) {
    if (!data) return;
    state.real = !!data.real;
    state.ordersEnabled = !!data.orders_enabled;
    state.whatsapp = data.whatsapp || FALLBACK_WHATSAPP;
    state.phone = data.phone || data.whatsapp || FALLBACK_WHATSAPP;
    if (data.real && Array.isArray(data.categories) && data.categories.length) {
      state.categories = data.categories.map(function (category) {
        return {
          id: category.id,
          label: category.name || category.label || "",
          photo: category.photo || null,
          photo2: category.photo2 || null,
          items: (category.items || []).map(function (item) {
            return {
              id: item.id,
              name: item.name,
              description: item.description || "",
              price: Number(item.price) || 0,
              available: item.available === 0 ? 0 : 1,
              photo: item.photo || ""
            };
          })
        };
      });
    } else {
      state.categories = SAMPLE_MENU;
    }
    state.categories.forEach(function (category) {
      category.products = buildProducts(category.items || []);
    });
    // لو صنف كان في السلة وبقى مقفول، بيتشال منها ومش بنخلي العميل يطلب حاجة خلصت.
    var dropped = 0;
    Object.keys(state.cart).forEach(function (id) {
      var item = allItems().filter(function (row) { return row.id === id; })[0];
      if (!item || item.available === 0) {
        delete state.cart[id];
        dropped += 1;
      }
    });
    if (dropped) {
      try { localStorage.setItem("bonde.cart", JSON.stringify(state.cart)); } catch (error) { /* ignore */ }
      favNotice(dropped === 1
        ? "صنف في سلتك خلص، شيلناه من السلة."
        : "أصناف في سلتك خلصت، شيلناها من السلة.");
    }
    state.offers = Array.isArray(data.offers) ? data.offers : [];
    state.areas = Array.isArray(data.areas) ? data.areas : [];
    state.closedReason = data.closed_reason || "";
    if (state.area && state.area !== "__other__" && !state.areas.some(function (area) { return area.name === state.area; })) {
      state.area = "";
    }
    if (data.restaurant) state.restaurant = data.restaurant;
    if (!findCategory(state.active)) state.active = state.categories[0] ? state.categories[0].id : "";
  }

  function installHint() {
    if (!/Android/i.test(navigator.userAgent)) return null;
    if (window.matchMedia("(display-mode: standalone)").matches) return null;
    if (localStorage.getItem("bonde.installHint") === "off") return null;
    if (!state.installPrompt) return null;

    var dismiss = el("button", { type: "button", className: "bonde-install-x", "aria-label": "إخفاء", text: "×" });
    dismiss.addEventListener("click", function () {
      state.installPrompt = null;
      try { localStorage.setItem("bonde.installHint", "off"); } catch (error) { /* ignore */ }
      render();
    });
    var install = el("button", { type: "button", className: "bonde-install-btn", text: T("ثبّت") });
    install.addEventListener("click", function () {
      var prompt = state.installPrompt;
      if (!prompt) return;
      prompt.prompt();
      prompt.userChoice.then(function () {
        state.installPrompt = null;
        try { localStorage.setItem("bonde.installHint", "off"); } catch (error) { /* ignore */ }
        render();
      }).catch(function () {});
    });

    return el("div", { className: "bonde-install" }, [
      el("span", { className: "bonde-install-text", text: T("ثبّت بونتي على شاشتك واطلب أسرع.") }),
      install,
      dismiss
    ]);
  }

  function registerWorker() {
    if (!("serviceWorker" in navigator)) return;
    if (location.protocol !== "https:" && location.hostname !== "localhost") return;
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("/sw.js").catch(function () { /* ignore */ });
    });
  }

  function boot() {
    registerWorker();
    window.addEventListener("beforeinstallprompt", function (event) {
      event.preventDefault();
      state.installPrompt = event;
      render();
    });
    loadCart();
    loadGuest();
    try { state.area = localStorage.getItem("bonde.area") || ""; } catch (error) { /* ignore */ }
    render();
    fetch("/api/auth/me", { credentials: "same-origin", headers: { accept: "application/json" } })
      .then(function (response) { return response.ok ? response.json() : null; })
      .then(function (data) {
        state.user = data && data.role ? data : null;
        if (state.user && state.user.address && !state.address) state.address = state.user.address;
        if (state.user) {
          if (!String(state.guest.name || "").trim() && state.user.name) state.guest.name = state.user.name;
          if (!String(state.guest.phone || "").trim() && state.user.phone) state.guest.phone = phoneForDisplay(state.user.phone);
        }
        loadFavorites();
        render();
      })
      .catch(function () {});
    fetch("/api/menu", { headers: { accept: "application/json" } })
      .then(function (response) { return response.ok ? response.json() : null; })
      .then(function (data) {
        if (data) applyData(data);
        state.ready = true;
        render();
      })
      .catch(function () { render(); });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
