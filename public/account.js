/* حساب العميل: تسجيل الدخول، حساب جديد، بياناتي، وطلباتي السابقة. */
(function () {
  "use strict";

  var T = function (text) { return window.BONDE_I18N ? window.BONDE_I18N.t(text) : text; };
  var IS_EN = function () { return !!(window.BONDE_I18N && window.BONDE_I18N.isEnglish()); };

  var state = { user: null, mode: "login", orders: null, favorites: null,
    points: null,
    complaintSent: false, busy: false, msg: null,
    totp: null, loginId: "", loginPass: "",
    totpState: null, totpBusy: false, totpStart: null, totpCodes: null };

  var ORDER_STATUS = { pending: "لسه ما اتأكدش", new: "جديد", preparing: "بيتجهز", ready: "جاهز", on_the_way: "في الطريق", done: "تم" };
  var ORDER_TYPE = { delivery: "توصيل", pickup: "استلام", dinein: "في المطعم" };

  function el(tag, props, children) {
    var node = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach(function (key) {
        var value = props[key];
        if (value === null || value === undefined || value === false) return;
        if (key === "className") node.className = value;
        else if (key === "text") node.textContent = value;
        else if (key === "value") node.value = value;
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

  function api(path, body) {
    var options = {
      method: body ? "POST" : "GET",
      credentials: "same-origin",
      headers: { accept: "application/json", "x-bonde": "1" }
    };
    if (body) {
      options.headers["content-type"] = "application/json";
      options.body = JSON.stringify(body);
    }
    return fetch(path, options).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (data) {
        if (!response.ok) {
          var error = new Error((data && data.error) || "حصلت مشكلة، جرب تاني.");
          error.status = response.status;
          throw error;
        }
        return data;
      });
    });
  }

  function money(value) {
    return IS_EN() ? value + " EGP" : value + " ج.م";
  }

  function setMessage(text, tone) {
    state.msg = text ? { text: text, tone: tone || "ok" } : null;
    render();
  }

  function messageNode() {
    if (!state.msg) return null;
    return el("p", { className: "bonde-status", "data-tone": state.msg.tone, text: state.msg.text });
  }

  function field(label, input, hint) {
    return el("div", {}, [
      el("label", { className: "bonde-field-label", text: label }),
      input,
      hint ? el("span", { className: "bonde-field-hint", text: hint }) : null
    ]);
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

  function formatTime(value) {
    try {
      return new Date(value).toLocaleTimeString(IS_EN() ? "en-GB" : "ar-EG", { hour: "2-digit", minute: "2-digit" });
    } catch (error) {
      return value;
    }
  }

  function formatDate(value) {
    try {
      var date = new Date(value);
      var locale = IS_EN() ? "en-GB" : "ar-EG";
      return date.toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" }) + " · " +
        date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
    } catch (error) {
      return value;
    }
  }

  /* ---------- login / signup ---------- */

  function authView() {
    var isLogin = state.mode === "login";
    var identifier = el("input", { className: "bonde-input", type: "text", autocomplete: "username", inputmode: "tel", placeholder: T("الموبايل"), value: state.loginId || "" });
    var nameInput = el("input", { className: "bonde-input", type: "text", autocomplete: "name", placeholder: T("اسمك") });
    var phoneInput = el("input", { className: "bonde-input", type: "tel", inputmode: "tel", autocomplete: "tel", placeholder: "01xxxxxxxxx" });
    var addressInput = el("input", { className: "bonde-input", type: "text", autocomplete: "street-address", placeholder: "العنوان (اختياري)" });
    var password = el("input", { className: "bonde-input", type: "password", autocomplete: isLogin ? "current-password" : "new-password", placeholder: T("كلمة السر"), value: state.loginPass || "" });
    var codeInput = el("input", { className: "bonde-input", type: "text", inputmode: "numeric", autocomplete: "one-time-code", maxlength: "20", placeholder: "123456" });
    var submit = el("button", {
      className: "bonde-btn is-primary is-wide", type: "submit",
      text: state.busy ? "لحظة..." : state.totp ? "تأكيد الكود" : isLogin ? "دخول" : "اعمل حساب"
    });

    var form = el("form", { className: "bonde-form" }, [
      isLogin ? field("الموبايل", identifier) : field("اسمك", nameInput),
      isLogin ? null : field("الموبايل", phoneInput, "بنستخدمه عشان نعرف طلباتك."),
      isLogin ? null : field("العنوان", addressInput, "لو عايز نحفظه لطلباتك الجاية."),
      field("كلمة السر", password, isLogin ? null : "8 حروف على الأقل."),
      state.totp ? field("كود التحقق", codeInput, "٦ أرقام من تطبيق Authenticator، أو كود استرجاع.") : null,
      state.totp ? el("p", { className: "file-fact", text: T("التحقق بخطوتين شغال على الحساب ده.") }) : null,
      messageNode(),
      submit
    ]);

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (state.busy) return;
      var typedId = identifier.value.trim();
      var typedPass = password.value;
      var typedCode = codeInput.value.trim();
      if (isLogin) {
        state.loginId = typedId;
        state.loginPass = typedPass;
      }
      state.busy = true;
      render();

      var payload = isLogin
        ? { identifier: typedId, password: typedPass }
        : {
          name: nameInput.value.trim(),
          phone: phoneInput.value.trim(),
          password: typedPass,
          address: addressInput.value.trim()
        };
      if (isLogin && state.totp) {
        payload.challenge = state.totp.challenge;
        payload.code = typedCode;
      }

      api(isLogin ? "/api/auth/login" : "/api/auth/signup", payload).then(function (data) {
        state.busy = false;
        if (data && data.totp_required) {
          state.totp = { challenge: data.challenge };
          state.msg = null;
          render();
          return;
        }
        state.totp = null;
        state.loginPass = "";
        state.msg = null;
        if (data.role === "owner" || data.role === "admin") {
          window.location.href = "/admin";
          return;
        }
        if (data.role === "cashier") {
          window.location.href = "/cashier";
          return;
        }
        state.user = data;
        loadOrders();
      }).catch(function (error) {
        state.busy = false;
        setMessage(error.message, "error");
      });
    });

    var switchButton = el("button", {
      type: "button", className: "bonde-btn is-small",
      text: isLogin ? "معنديش حساب — اعمل حساب جديد" : "عندي حساب — سجل الدخول"
    });
    switchButton.addEventListener("click", function () {
      state.mode = isLogin ? "signup" : "login";
      state.msg = null;
      render();
    });

    return el("main", { className: "file-card", dir: IS_EN() ? "ltr" : "rtl", lang: IS_EN() ? "en" : "ar", "data-width": "fluid" }, [
      el("header", { className: "file-header" }, [
        el("h1", { className: "file-title", text: T("حسابي") }),
        el("p", { className: "file-fact", text: T("بونتي · طلباتك محفوظة") }),
        el("p", { className: "file-intro", text: T("سجل حسابك عشان نحفظ اسمك ورقمك وعنوانك، وتلاقي طلباتك اللي فاتت في أي وقت.") })
      ]),
      el("div", { className: "bonde-logo-wrap" }, [
        el("img", { className: "bonde-logo", src: "/assets/LT6HM2BD.webp", alt: "شعار رستورانتي بونتي" })
      ]),
      el("section", { className: "file-group" }, [
        el("h2", { className: "file-group-heading", text: isLogin ? "تسجيل الدخول" : "حساب جديد" }),
        form,
        el("div", { className: "bonde-actions" }, [switchButton])
      ]),
      complaintSection(),
      el("footer", { className: "file-closing" }, [
        el("div", { text: "الطلب لسه بيتحول على واتساب المطعم. مفيش دفع أونلاين." }),
        el("div", { className: "bonde-footer-links" }, [
          el("a", { className: "file-link", href: "/", text: T("رجوع للمنيو") }),
          languageToggle()
        ])
      ])
    ]);
  }

  /* ---------- profile ---------- */

  function loadOrders() {
    api("/api/orders")
      .then(function (data) { state.orders = data.orders || []; render(); })
      .catch(function () { state.orders = []; render(); });
  }

  function ordersSection() {
    if (!state.orders) {
      return el("section", { className: "file-group" }, [
        el("h2", { className: "file-group-heading", text: T("طلباتي") }),
        el("p", { className: "bonde-loading", text: T("بنجيب طلباتك...") })
      ]);
    }
    if (!state.orders.length) {
      return el("section", { className: "file-group" }, [
        el("h2", { className: "file-group-heading", text: T("طلباتي") }),
        el("p", { className: "file-p", text: T("مفيش طلبات محفوظة لسه. أول طلب تأكده من الموقع بيتحفظ هنا.") })
      ]);
    }

    return el("section", { className: "file-group" }, [
      el("h2", { className: "file-group-heading", text: T("طلباتي") })
    ].concat(state.orders.map(function (order) {
      var fulfillment = order.fulfillment || "delivery";
      var history = order.history || [];

      var pending = order.status === "pending";
      var head = el("div", { className: "bonde-order-head" }, [
        el("span", { className: "bonde-item-name", text: formatDate(order.created_at) }),
        el("span", { className: "bonde-tag", text: T(ORDER_TYPE[fulfillment] || ORDER_TYPE.delivery) }),
        el("span", { className: "bonde-tag", "data-status": order.status, text: T(ORDER_STATUS[order.status] || order.status) })
      ]);

      var lines = (order.items || []).map(function (line) {
        return el("div", { className: "bonde-row-sub", text: line.qty + " × " + line.name + " — " + money(line.qty * line.price) });
      });

      var steps = null;
      if (history.length) {
        steps = el("div", { className: "bonde-steps" }, history.map(function (event, index) {
          return el("div", { className: "bonde-step-line" + (index === history.length - 1 ? " is-current" : "") }, [
            el("span", { text: T(ORDER_STATUS[event.status] || event.status) }),
            el("span", { text: formatTime(event.at) })
          ]);
        }));
      }

      var reorder = el("button", { type: "button", className: "bonde-btn is-small", text: T("اطلب تاني") });
      reorder.addEventListener("click", function () {
        var cart = {};
        (order.items || []).forEach(function (line) {
          if (!line.id) return;
          cart[line.id] = Math.min(20, Math.max(1, Number(line.qty) || 1));
        });
        try { localStorage.setItem("bonde.cart", JSON.stringify(cart)); } catch (error) { /* ignore */ }
        window.location.href = "/";
      });

      return el("div", { className: "bonde-item" }, [
        el("div", { className: "bonde-item-main" }, [
          head,
          pending
            ? el("div", { className: "bonde-item-desc", text: T("الطلب ده محفوظ بس المطعم لسه ما استلمش رسالة الواتساب. ابعت الرسالة اللي فتحتلك والمطعم هيأكده.") })
            : null,
          el("div", { className: "bonde-item-desc" }, lines),
          order.note ? el("div", { className: "bonde-item-desc", text: "ملاحظة: " + order.note }) : null,
          el("div", { className: "bonde-item-price", text: "الإجمالي " + money(order.total) }),
          el("div", { className: "bonde-row-sub", text: "رقم الطلب: " + String(order.id).slice(-6).toUpperCase() }),
          el("div", { className: "bonde-actions" }, [reorder]),
          steps
        ])
      ]);
    })));
  }

  function loadFavorites() {
    api("/api/favorites")
      .then(function (data) {
        state.favorites = data.items || [];
        render();
      })
      .catch(function () { state.favorites = []; render(); });
  }

  function favoritesSection() {
    if (!state.favorites) return null;
    var heading = el("h2", { className: "file-group-heading", text: T("المفضلة") });
    if (!state.favorites.length) {
      return el("section", { className: "file-group" }, [
        heading,
        el("p", { className: "file-p" }, [
          "مفيش أصناف في المفضلة. اضغط القلب جنب أي صنف في ",
          el("a", { className: "file-link", href: "/", text: T("المنيو") }),
          " وهتلاقيه هنا."
        ])
      ]);
    }
    return el("section", { className: "file-group" }, [heading].concat(state.favorites.map(function (item) {
      var remove = el("button", { type: "button", className: "bonde-btn is-small", text: T("شيل") });
      remove.addEventListener("click", function () {
        api("/api/favorites", { item_id: item.id, on: false })
          .then(function (data) {
            state.favorites = (state.favorites || []).filter(function (row) { return row.id !== item.id; });
            render();
          })
          .catch(function (error) { setMessage(error.message, "error"); });
      });
      return el("div", { className: "bonde-row" }, [
        el("div", { className: "bonde-row-main" }, [
          el("div", { className: "bonde-row-name", text: item.name }),
          item.description ? el("div", { className: "bonde-row-sub", text: item.description }) : null,
          el("div", { className: "bonde-row-price", text: money(item.price) }),
          item.available ? null : el("div", { className: "bonde-row-sub", text: T("مش متاح دلوقتي") })
        ]),
        el("div", { className: "bonde-row-actions" }, [remove])
      ]);
    })));
  }

  function loadPoints() {
    api("/api/points")
      .then(function (data) { state.points = data; render(); })
      .catch(function () { state.points = { balance: 0, entries: [], rate: 0 }; render(); });
  }

  function pointsSection() {
    if (!state.points) return null;
    var points = state.points;
    var rows = (points.entries || []).map(function (entry) {
      return el("div", { className: "bonde-step-line" }, [
        el("span", { text: IS_EN() ? "+" + entry.points + " pts" : "+" + entry.points + " نقطة" }),
        el("span", { text: formatDate(entry.created_at) })
      ]);
    });
    return el("section", { className: "file-group" }, [
      el("h2", { className: "file-group-heading", text: T("نقاطي") }),
      el("div", { className: "bonde-cartbar" }, [
        el("span", { className: "bonde-cartbar-count", text: T("رصيدك") }),
        el("span", { className: "bonde-cartbar-total", text: IS_EN() ? String(points.balance) + " pts" : String(points.balance) + " نقطة" })
      ]),
      el("p", { className: "bonde-field-hint", text: points.rate
        ? (IS_EN()
          ? "You earn " + points.rate + " point(s) for every 10 EGP in an order. Points are added on each confirmed order."
          : "بتكسب " + points.rate + " نقطة عن كل 10 جنيه في الطلب. النقاط بتتسجل مع كل طلب مؤكد.")
        : (IS_EN() ? "Points are switched off in the restaurant settings." : "النقاط متقفولة دلوقتي من إعدادات المطعم.") }),
      rows.length ? el("div", { className: "bonde-steps" }, rows) : null
    ]);
  }

  function complaintSection() {
    if (state.complaintSent) {
      return el("section", { className: "file-group" }, [
        el("h2", { className: "file-group-heading", text: T("شكوى أو ملاحظة") }),
        el("p", { className: "bonde-status", "data-tone": "ok", text: T("وصلتنا شكوتك، والمطعم هيراجعها.") })
      ]);
    }

    var user = state.user || {};
    var nameInput = el("input", { className: "bonde-input", type: "text", value: user.name || "", placeholder: T("اسمك") });
    var phoneInput = el("input", { className: "bonde-input", type: "tel", inputmode: "tel", value: user.phone || "", placeholder: "01xxxxxxxxx" });
    var orderInput = el("input", { className: "bonde-input", type: "text", placeholder: "اختياري", maxlength: "60" });
    var messageInput = el("textarea", { className: "bonde-note", rows: "4", placeholder: "اكتب شكوتك أو ملاحظتك" });

    var send = el("button", { type: "button", className: "bonde-btn is-primary is-small", text: T("ابعت") });
    send.addEventListener("click", function () {
      if (state.busy) return;
      var message = messageInput.value.trim();
      if (message.length < 5) { setMessage("اكتب شكوتك أو ملاحظتك.", "error"); return; }
      if (!nameInput.value.trim() && !phoneInput.value.trim()) {
        setMessage("اكتب اسمك أو رقمك عشان نقدر نرد عليك.", "error");
        return;
      }
      state.busy = true;
      render();
      api("/api/complaints", {
        name: nameInput.value.trim(),
        phone: phoneInput.value.trim(),
        order_id: orderInput.value.trim(),
        message: message
      }).then(function () {
        state.busy = false;
        state.complaintSent = true;
        state.msg = null;
        render();
      }).catch(function (error) {
        state.busy = false;
        setMessage(error.message, "error");
      });
    });

    return el("section", { className: "file-group" }, [
      el("h2", { className: "file-group-heading", text: T("شكوى أو ملاحظة") }),
      el("p", { className: "bonde-field-hint", text: T("لو حاجة مش عاجبتك في الطلب أو الخدمة، اكتبها هنا والمطعم يشوفها.") }),
      el("div", { className: "bonde-form" }, [
        field("اسمك", nameInput),
        field("رقمك", phoneInput),
        field("رقم الطلب", orderInput, "لو عندك رقم الطلب اكتبه، أو سيبه فاضي."),
        el("div", {}, [el("label", { className: "bonde-field-label", text: T("شكوتك") }), messageInput]),
        messageNode(),
        el("div", { className: "bonde-form-actions" }, [send])
      ])
    ]);
  }

  function installSection() {
    var link = el("a", { className: "bonde-btn is-primary is-small", href: "/install", text: T("خطوات التثبيت") });
    return el("section", { className: "file-group" }, [
      el("h2", { className: "file-group-heading", text: T("ثبّت بونتي على موبايلك") }),
      el("p", { className: "file-p", text: T("أيقونة بونتي على شاشتك، وتفتحها بضغطة واحدة. من غير متجر ومن غير تحميل.") }),
      el("div", { className: "bonde-actions" }, [link])
    ]);
  }

  /* ---------- التحقق بخطوتين ---------- */

  function totpSection() {
    var status = state.totpState;
    var body = [];

    if (!status) {
      body.push(el("p", { className: "file-fact", text: "بنجهز الحالة..." }));
    } else if (state.totpCodes) {
      body.push(el("p", { className: "file-p", text: T("احفظ الأكواد دي في مكان آمن. كل كود بيشتغل مرة واحدة، وبيهمك لو الموبايل ضاع.") }));
      var list = el("div", { className: "bonde-recovery" });
      state.totpCodes.forEach(function (code) {
        list.appendChild(el("code", { className: "bonde-recovery-code", text: code }));
      });
      body.push(list);
      body.push(el("button", {
        type: "button", className: "bonde-btn is-small",
        text: T("خلصت، خبّيتهم"), onclick: function () { state.totpCodes = null; render(); }
      }));
    } else if (state.totpStart) {
      body.push(el("p", { className: "file-p", text: T("١. افتح تطبيق Authenticator على موبايلك واعمل «إضافة حساب» يدوي.") }));
      body.push(el("p", { className: "file-p", text: T("٢. اكتب الكود ده:") }));
      body.push(el("code", { className: "bonde-secret", text: state.totpStart.secret.replace(/(.{4})/g, "$1 ").trim() }));
      body.push(el("p", { className: "file-p" }, [
        el("a", { className: "file-link", href: state.totpStart.uri, text: T("أو دوس هنا لو التطبيق على نفس الموبايل") })
      ]));
      body.push(el("p", { className: "file-p", text: T("٣. اكتب الست أرقام اللي بتظهر في التطبيق عشان نتأكد إنه شغال.") }));
      var confirmCode = el("input", { className: "bonde-input", type: "text", inputmode: "numeric", autocomplete: "one-time-code", maxlength: "6", placeholder: "123456" });
      var confirmBtn = el("button", {
        type: "button", className: "bonde-btn is-primary is-small",
        text: state.totpBusy ? "بنتأكد..." : T("تأكيد وتشغيل")
      });
      confirmBtn.addEventListener("click", function () {
        if (state.totpBusy) return;
        state.totpBusy = true;
        render();
        api("/api/auth/totp", { action: "confirm", code: confirmCode.value.trim() })
          .then(function (data) {
            state.totpBusy = false;
            state.totpStart = null;
            state.totpCodes = (data && data.codes) || [];
            state.totpState = { enabled: true, pending: false, recovery_left: (data.codes || []).length };
            setMessage("التحقق بخطوتين شغال.", "ok");
          })
          .catch(function (error) {
            state.totpBusy = false;
            setMessage(error.message, "error");
          });
      });
      body.push(confirmCode);
      body.push(confirmBtn);
    } else if (status.enabled) {
      body.push(el("p", { className: "file-p", text: T("التحقق بخطوتين شغال على حسابك. الدخول بيطلب كلمة السر + كود من تطبيق Authenticator.") }));
      body.push(el("p", { className: "file-fact", text: "أكواد الاسترجاع المتبقية: " + (status.recovery_left || 0) }));
      var pass1 = el("input", { className: "bonde-input", type: "password", autocomplete: "current-password", placeholder: T("كلمة السر") });
      var newCodes = el("button", { type: "button", className: "bonde-btn is-small", text: T("أكواد استرجاع جديدة") });
      newCodes.addEventListener("click", function () {
        if (state.totpBusy) return;
        if (!pass1.value) { setMessage("اكتب كلمة السر الأول.", "error"); return; }
        state.totpBusy = true;
        api("/api/auth/totp", { action: "recovery", password: pass1.value })
          .then(function (data) {
            state.totpBusy = false;
            state.totpCodes = (data && data.codes) || [];
            state.totpState = { enabled: true, pending: false, recovery_left: (data.codes || []).length };
            render();
          })
          .catch(function (error) { state.totpBusy = false; setMessage(error.message, "error"); });
      });
      var turnOff = el("button", { type: "button", className: "bonde-btn is-small", text: T("أوقفه") });
      turnOff.addEventListener("click", function () {
        if (state.totpBusy) return;
        if (!pass1.value) { setMessage("اكتب كلمة السر الأول.", "error"); return; }
        state.totpBusy = true;
        api("/api/auth/totp", { action: "disable", password: pass1.value })
          .then(function () {
            state.totpBusy = false;
            state.totpState = { enabled: false, pending: false, recovery_left: 0 };
            state.totpStart = null;
            setMessage("التحقق بخطوتين اتوقف.", "ok");
          })
          .catch(function (error) { state.totpBusy = false; setMessage(error.message, "error"); });
      });
      body.push(pass1);
      body.push(el("div", { className: "bonde-actions" }, [newCodes, turnOff]));
    } else {
      body.push(el("p", { className: "file-p", text: T("حماية زيادة لحسابك: بعد كلمة السر، التطبيق بيطلب كود ٦ أرقام من موبايلك. مجاني، وبدون رسايل SMS.") }));
      var startBtn = el("button", {
        type: "button", className: "bonde-btn is-primary is-small",
        text: state.totpBusy ? "لحظة..." : T("شغّل التحقق بخطوتين")
      });
      startBtn.addEventListener("click", function () {
        if (state.totpBusy) return;
        state.totpBusy = true;
        render();
        api("/api/auth/totp", { action: "start" })
          .then(function (data) {
            state.totpBusy = false;
            state.totpStart = { secret: data.secret, uri: data.uri };
            state.msg = null;
            render();
          })
          .catch(function (error) { state.totpBusy = false; setMessage(error.message, "error"); });
      });
      body.push(startBtn);
    }

    return el("section", { className: "file-group" }, [
      el("h2", { className: "file-group-heading", text: T("التحقق بخطوتين") }),
      messageNode()
    ].concat(body));
  }

  function loadTotpState() {
    api("/api/auth/totp").then(function (data) {
      state.totpState = (data && data.totp) || { enabled: false, pending: false, recovery_left: 0 };
      render();
    }).catch(function () {
      state.totpState = null;
    });
  }

  function profileView() {
    var user = state.user;
    var nameInput = el("input", { className: "bonde-input", type: "text", value: user.name || "" });
    var phoneInput = el("input", { className: "bonde-input", type: "tel", inputmode: "tel", value: user.phone || "" });
    var addressInput = el("input", { className: "bonde-input", type: "text", value: user.address || "", placeholder: "مثال: ٥ شارع الهرم، الجيزة" });

    var save = el("button", { type: "button", className: "bonde-btn is-primary is-small", text: T("احفظ بياناتي") });
    save.addEventListener("click", function () {
      if (state.busy) return;
      state.busy = true;
      render();
      api("/api/auth/profile", { name: nameInput.value.trim(), phone: phoneInput.value.trim(), address: addressInput.value.trim() })
        .then(function (data) {
          state.busy = false;
          state.user.name = data.name;
          state.user.phone = data.phone;
          state.user.address = data.address;
          setMessage("بياناتك اتحفظت.", "ok");
        })
        .catch(function (error) {
          state.busy = false;
          setMessage(error.message, "error");
        });
    });

    var logout = el("button", { type: "button", className: "bonde-btn is-small", text: T("خروج") });
    logout.addEventListener("click", function () {
      var clearAll = function () {
        state.user = null;
        state.orders = null;
        state.msg = null;
        state.mode = "login";
        state.totp = null;
        state.totpState = null;
        state.totpStart = null;
        state.totpCodes = null;
        state.loginPass = "";
        render();
      };
      api("/api/auth/logout", {}).then(clearAll).catch(clearAll);
    });

    return el("main", { className: "file-card", dir: IS_EN() ? "ltr" : "rtl", lang: IS_EN() ? "en" : "ar", "data-width": "fluid" }, [
      el("header", { className: "file-header" }, [
        el("h1", { className: "file-title", text: (IS_EN() ? "Hi " : "أهلاً ") + (user.name || "") }),
        el("p", { className: "file-fact", text: user.phone || "" }),
        el("p", { className: "file-intro", text: IS_EN() ? "Edit your details and see your past orders here." : "من هنا تعدل بياناتك وتشوف طلباتك اللي فاتت." })
      ]),
      el("section", { className: "file-group" }, [
        el("h2", { className: "file-group-heading", text: T("بياناتي") }),
        el("div", { className: "bonde-form" }, [
          field("الاسم", nameInput),
          field("الموبايل", phoneInput),
          field("العنوان", addressInput, "بيتحفظ مع طلباتك عشان يسهل عليك."),
          messageNode(),
          el("div", { className: "bonde-form-actions" }, [save, logout])
        ])
      ]),
      totpSection(),
      installSection(),
      ordersSection(),
      pointsSection(),
      favoritesSection(),
      complaintSection(),
      el("footer", { className: "file-closing" }, [
        el("div", { className: "bonde-footer-links" }, [
          el("a", { className: "file-link", href: "/", text: T("رجوع للمنيو") }),
          languageToggle()
        ])
      ])
    ]);
  }

  function render() {
    var root = document.getElementById("root");
    if (!root) return;
    if (state.user && !state.totpState) loadTotpState();
    root.innerHTML = "";
    root.appendChild(state.user ? profileView() : authView());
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
    api("/api/auth/me")
      .then(function (data) {
        if (data && (data.role === "owner" || data.role === "admin")) {
          window.location.href = "/admin";
          return;
        }
        if (data && data.role === "cashier") {
          window.location.href = "/cashier";
          return;
        }
        if (data && data.role) {
          state.user = data;
          loadOrders();
          loadFavorites();
          loadPoints();
        } else {
          render();
        }
      })
      .catch(function () { render(); });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
