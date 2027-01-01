/* لوحة صاحب المطعم: تسجيل الدخول، تعديل الأقسام والأصناف والأسعار،
   وتشغيل المنيو الحقيقي والطلبات. كل حاجة بتتحفظ في قاعدة البيانات
   والسيرفر بيتأكد بنفسه إن اللي بيعدل هو صاحب المطعم. */
(function () {
  "use strict";

  var state = {
    staff: null,
    staffBusy: false,
    user: null,
    data: null,
    view: "menu",
    active: null,
    editing: null,
    adding: false,
    pendingPhotos: {},
    editingOffer: null,
    orders: null,
    stats: null,
    complaints: null,
    complaintsBusy: false,
    ordersBusy: false,
    addingOffer: false,
    catEdit: false,
    pendingPhoto: null,
    areasDraft: null,
    freshSeen: null,
    push: null,
    pushBusy: false,
    alertsOn: false,
    busy: false,
    msg: null,
    totp: null,
    loginId: "",
    loginPass: "",
    errors: null,
    errorsBusy: false
  };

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
    return value + " ج.م";
  }

  function setMessage(text, tone) {
    state.msg = text ? { text: text, tone: tone || "ok" } : null;
    render();
  }

  function messageNode() {
    if (!state.msg) return null;
    return el("p", { className: "bonde-status", "data-tone": state.msg.tone, text: state.msg.text });
  }

  function logo(size) {
    return el("img", {
      className: size === "small" ? "bonde-logo is-small" : "bonde-logo",
      src: "/assets/LT6HM2BD.webp",
      alt: "شعار رستورانتي بونتي",
      style: size === "small" ? "width:44px;height:44px;object-fit:contain" : ""
    });
  }

  /* ---------- login ---------- */

  function loginView() {
    var identifier = el("input", { className: "bonde-input", id: "login-id", type: "text", autocomplete: "username", inputmode: "email", placeholder: "الموبايل أو الإيميل", value: state.loginId || "" });
    var password = el("input", { className: "bonde-input", id: "login-pass", type: "password", autocomplete: "current-password", placeholder: "كلمة السر", value: state.loginPass || "" });
    var codeInput = el("input", { className: "bonde-input", id: "login-code", type: "text", inputmode: "numeric", autocomplete: "one-time-code", maxlength: "20", placeholder: "123456" });
    var submit = el("button", { className: "bonde-btn is-primary is-wide", type: "submit", text: state.busy ? "بيدخل..." : state.totp ? "تأكيد الكود" : "دخول" });

    var form = el("form", { className: "bonde-form" }, [
      el("div", {}, [
        el("label", { className: "bonde-field-label", for: "login-id", text: "الموبايل أو الإيميل" }),
        identifier
      ]),
      el("div", {}, [
        el("label", { className: "bonde-field-label", for: "login-pass", text: "كلمة السر" }),
        password
      ]),
      state.totp ? el("div", {}, [
        el("label", { className: "bonde-field-label", for: "login-code", text: "كود التحقق" }),
        codeInput,
        el("p", { className: "bonde-hint", text: "٦ أرقام من تطبيق Authenticator، أو كود استرجاع." })
      ]) : null,
      messageNode(),
      submit
    ]);
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (state.busy) return;
      var id = identifier.value.trim();
      var pass = password.value;
      var code = codeInput.value.trim();
      if (!id || !pass) {
        setMessage("اكتب الموبايل أو الإيميل وكلمة السر.", "error");
        return;
      }
      if (state.totp && !code) {
        setMessage("اكتب كود التحقق.", "error");
        return;
      }
      state.loginId = id;
      state.loginPass = pass;
      state.busy = true;
      render();
      var payload = { identifier: id, password: pass };
      if (state.totp) { payload.challenge = state.totp.challenge; payload.code = code; }
      api("/api/auth/login", payload)
        .then(function (data) {
          state.busy = false;
          if (data && data.totp_required) {
            state.totp = { challenge: data.challenge };
            state.msg = null;
            render();
            return;
          }
          state.totp = null;
          state.loginPass = "";
          if (data.role !== "owner" && data.role !== "admin") {
            state.user = null;
            setMessage("الحساب ده مش حساب صاحب المطعم.", "error");
            return;
          }
          state.user = data;
          loadDashboard();
        })
        .catch(function (error) {
          state.busy = false;
          setMessage(error.message, "error");
        });
    });

    return el("main", { className: "file-card", dir: "rtl", lang: "ar", "data-width": "fluid" }, [
      el("header", { className: "file-header" }, [
        el("h1", { className: "file-title", text: "لوحة المطعم" }),
        el("p", { className: "file-fact", text: "بونتي · تعديل المنيو والأسعار" }),
        el("p", { className: "file-intro", text: "دخول صاحب المطعم بس. من هنا بتعدل الأصناف والأسعار وتفتح الطلبات." })
      ]),
      el("div", { className: "bonde-logo-wrap" }, [logo()]),
      el("section", { className: "file-group" }, [
        el("h2", { className: "file-group-heading", text: "تسجيل الدخول" }),
        form
      ]),
      el("footer", { className: "file-closing", text: "لو نسيت كلمة السر، اطلب من مساعدك يعملها من جديد." })
    ]);
  }

  /* ---------- dashboard ---------- */

  function loadStats() {
    var now = new Date();
    var startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
    var weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
    api("/api/admin/stats?from=" + encodeURIComponent(startToday) + "&week_from=" + encodeURIComponent(weekAgo))
      .then(function (data) { state.stats = data; render(); })
      .catch(function () { /* الإحصائيات مش حرجة */ });
  }

  function loadDashboard() {
    state.msg = null;
    render();
    api("/api/admin/menu")
      .then(function (data) {
        state.data = data;
        var categories = data.categories || [];
        if (!state.active || !findCategory(state.active)) {
          state.active = categories[0] ? categories[0].id : null;
        }
        render();
        loadStats();
        loadPush();
      })
      .catch(function (error) {
        if (error.status === 401 || error.status === 403) {
          state.user = null;
          setMessage("الجلسة انتهت، سجل الدخول تاني.", "error");
        } else {
          setMessage(error.message, "error");
        }
      });
  }

  function findCategory(id) {
    if (!state.data) return null;
    var list = state.data.categories || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function switchRow(title, description, checked, onToggle) {
    var button = el("button", {
      type: "button",
      className: "bonde-switch",
      role: "switch",
      "aria-checked": checked ? "true" : "false",
      "aria-label": title
    });
    button.addEventListener("click", function () { onToggle(!checked); });
    return el("div", { className: "bonde-switch-row" }, [
      el("div", { className: "bonde-switch-copy" }, [
        el("strong", { text: title }),
        el("span", { text: description })
      ]),
      button
    ]);
  }

  function statCard(label, value, hint) {
    return el("div", { className: "bonde-stat" }, [
      el("div", { className: "bonde-stat-label", text: label }),
      el("div", { className: "bonde-stat-value", text: value }),
      hint ? el("div", { className: "bonde-stat-hint", text: hint }) : null
    ]);
  }

  function statsSection() {
    if (!state.stats) return null;
    var stats = state.stats;
    var top = (stats.top_items || []).map(function (item) {
      return el("div", { className: "bonde-row-sub", text: item.qty + " × " + item.name + " — " + money(item.revenue) });
    });
    return el("section", { className: "file-group" }, [
      el("h2", { className: "file-group-heading", text: "أرقام النهارده" }),
      el("div", { className: "bonde-stats" }, [
        statCard("طلبات النهارده", String(stats.orders_today)),
        statCard("إيراد النهارده", money(stats.revenue_today), "إجمالي قبل المرتجع"),
        statCard("مرتجع النهارده", money(stats.refunds_today || 0), (Number(stats.refunds_count) || 0) + " مرتجع"),
        statCard("صافي النهارده", money(stats.net_today === undefined ? stats.revenue_today : stats.net_today), "بعد خصم المرتجع"),
        statCard("شغال دلوقتي", String(stats.pending), "طلبات لسه ما اتقفلتش")
      ]),
      el("div", {}, [
        el("div", { className: "bonde-field-label", text: "الأكثر طلبًا آخر ٧ أيام" }),
        top.length ? el("div", {}, top) : el("p", { className: "bonde-field-hint", text: "مفيش طلبات في آخر أسبوع." })
      ])
    ]);
  }

  function statusSection() {
    var settings = (state.data && state.data.settings) || {};
    var real = !!settings.menu_is_real;
    var orders = !!settings.orders_enabled;
    var auto = settings.auto_close !== false;

    return el("section", { className: "file-group" }, [
      el("h2", { className: "file-group-heading", text: "حالة المطعم" }),
      el("div", {}, [
        switchRow("المنيو الحقيقي", real
          ? "شغال: الزوار بيشوفوا أصنافك وأسعارك اللي كتبتها هنا."
          : "مقفول: الزوار بيشوفوا نسخة تجريبية بأسعار وهمية لحد ما تشغله.", real, function (next) {
          saveSettings({ menu_is_real: next });
        }),
        switchRow("استقبال الطلبات", orders
          ? "شغال: زرار تأكيد الطلب بيفتح واتساب بالطلب مكتوب."
          : "مقفول: زرار التأكيد مش هيفتح.", orders, function (next) {
          saveSettings({ orders_enabled: next });
        }),
        switchRow("قفل تلقائي", auto
          ? "شغال: الطلبات بتقفل لوحدها من السبت ٣ الفجر لحد الأحد ١٢ الضهر (بتوقيت القاهرة)."
          : "مقفول: الطلبات بتفضل زي ما انت ظابطها.", auto, function (next) {
          saveSettings({ auto_close: next });
        })
      ]),
      el("p", { className: "bonde-field-hint", text: settings.closed_reason === "auto"
        ? "الطلبات مقفولة تلقائي دلوقتي (السبت/الأحد). لو عايز تفتحها، شغّل استقبال الطلبات تاني وهي تفضل مفتوحة لحد ما الفترة تخلص."
        : (real && orders
          ? "الموقع شغال للعملاء دلوقتي."
          : "الزرار بيفتح بس لما المنيو الحقيقي واستقبال الطلبات يكونوا شغالين مع بعض.") }),
      el("div", { className: "bonde-form-actions" }, [notifyButton()])
    ]);
  }

  function saveSettings(patch) {
    if (state.busy) return;
    state.busy = true;
    render();
    api("/api/admin/settings", patch)
      .then(function () {
        state.busy = false;
        Object.keys(patch).forEach(function (key) { state.data.settings[key] = patch[key]; });
        setMessage("اتحفظ.", "ok");
      })
      .catch(function (error) {
        state.busy = false;
        setMessage(error.message, "error");
      });
  }

  function tabs() {
    var freshComplaints = 0;
    (state.complaints || []).forEach(function (row) { if (row.status !== "done") freshComplaints += 1; });
    var freshErrors = (state.errors && state.errors.count24) || 0;
    var views = [["menu", "المنيو"], ["offers", "العروض"], ["orders", "الطلبات"], ["complaints", freshComplaints ? "الشكاوى (" + freshComplaints + ")" : "الشكاوى"], ["settings", "الإعدادات"], ["errors", freshErrors ? "الأخطاء (" + freshErrors + ")" : "الأخطاء"]];
    return el("div", { className: "bonde-chipbar" }, views.map(function (pair) {
      return el("button", {
        type: "button", className: "bonde-chip", "aria-pressed": state.view === pair[0] ? "true" : "false",
        text: pair[1], onclick: function () {
          state.view = pair[0];
          state.msg = null;
          if (pair[0] === "orders") loadOrders();
          if (pair[0] === "complaints") loadComplaints();
          if (pair[0] === "errors") loadErrors();
          state.editing = null;
          state.adding = false;
          state.editingOffer = null;
          state.addingOffer = false;
          state.catEdit = false;
          render();
        }
      });
    }));
  }

  function categoryBar() {
    var categories = state.data.categories || [];
    var chips = categories.map(function (category) {
      return el("button", {
        type: "button", className: "bonde-chip", "aria-pressed": state.active === category.id ? "true" : "false",
        text: category.name, onclick: function () {
          state.active = category.id;
          state.editing = null;
          state.adding = false;
          state.catEdit = false;
          render();
        }
      });
    });
    chips.push(el("button", {
      type: "button", className: "bonde-chip", text: state.catEdit ? "إغلاق القسم" : "تعديل القسم",
      onclick: function () { state.catEdit = !state.catEdit; state.editing = null; state.adding = false; render(); }
    }));
    return el("div", { className: "bonde-chipbar" }, chips);
  }

  function photoPicker(onPicked, label) {
    var input = el("input", { type: "file", accept: "image/*", className: "bonde-hidden" });
    input.addEventListener("change", function () {
      var file = input.files && input.files[0];
      if (!file) return;
      shrinkImage(file, onPicked);
    });
    var button = el("button", { type: "button", className: "bonde-btn is-small", text: label || "اختار صورة من الموبايل" });
    button.addEventListener("click", function () { input.click(); });
    return el("div", { className: "bonde-photo-pick" }, [button, input]);
  }

  function shrinkImage(file, done) {
    var reader = new FileReader();
    reader.onload = function () {
      var image = new Image();
      image.onload = function () {
        var max = 1100;
        var scale = Math.min(1, max / Math.max(image.width, image.height));
        var canvas = document.createElement("canvas");
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
        var quality = 0.82;
        var dataUrl = canvas.toDataURL("image/jpeg", quality);
        while (dataUrl.length > 360000 && quality > 0.4) {
          quality -= 0.12;
          dataUrl = canvas.toDataURL("image/jpeg", quality);
        }
        done(dataUrl);
      };
      image.onerror = function () { done(null); };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function categoryEditor() {
    var category = findCategory(state.active);
    if (!category) return null;
    var nameInput = el("input", { className: "bonde-input", type: "text", value: category.name, maxlength: "40" });
    var photo = state.pendingPhoto || category.photo;
    var preview = el("img", { className: "bonde-photo-thumb", src: photo || "/assets/HN44V63T.webp", alt: "صورة القسم" });
    var photo2 = state.pendingPhoto2 !== null && state.pendingPhoto2 !== undefined ? state.pendingPhoto2 : (category.photo2 || "");
    var visibleBox = el("input", { type: "checkbox" });
    visibleBox.checked = !category.hidden;

    var save = el("button", { type: "button", className: "bonde-btn is-primary is-small", text: "احفظ القسم" });
    save.addEventListener("click", function () {
      if (state.busy) return;
      var name = nameInput.value.trim();
      if (!name) { setMessage("اسم القسم ما ينفعش يبقى فاضي.", "error"); return; }
      state.busy = true;
      render();
      var payload = {
        action: "save", id: category.id, name: name,
        photo: state.pendingPhoto || category.photo || null
      };
      if (state.pendingPhoto2 !== null && state.pendingPhoto2 !== undefined) payload.photo2 = state.pendingPhoto2;
      payload.hidden = visibleBox.checked ? 0 : 1;
      api("/api/admin/categories", payload).then(function (data) {
        state.busy = false;
        category.name = name;
        if (state.pendingPhoto) category.photo = state.pendingPhoto;
        if (data && data.category && data.category.photo2 !== undefined) category.photo2 = data.category.photo2;
        category.hidden = visibleBox.checked ? 0 : 1;
        state.pendingPhoto = null;
        state.pendingPhoto2 = null;
        state.catEdit = false;
        setMessage("القسم اتحدث.", "ok");
      }).catch(function (error) {
        state.busy = false;
        setMessage(error.message, "error");
      });
    });

    var categories = state.data.categories || [];
    var index = categories.indexOf(category);
    var up = el("button", { type: "button", className: "bonde-btn is-small", text: "قدّم", disabled: index <= 0 });
    up.addEventListener("click", function () { moveCategory(index, -1); });
    var down = el("button", { type: "button", className: "bonde-btn is-small", text: "أخّر", disabled: index >= categories.length - 1 });
    down.addEventListener("click", function () { moveCategory(index, 1); });

    return el("div", { className: "bonde-form" }, [
      el("div", {}, [
        el("label", { className: "bonde-field-label", text: "اسم القسم" }),
        nameInput
      ]),
      el("div", {}, [
        el("label", { className: "bonde-field-label", text: "صورة القسم" }),
        el("div", { className: "bonde-photo-pick" }, [
          preview,
          photoPicker(function (dataUrl) {
            if (!dataUrl) { setMessage("الصورة دي ما اشتغلتش، جرب صورة تانية.", "error"); return; }
            state.pendingPhoto = dataUrl;
            render();
          })
        ]),
        el("span", { className: "bonde-field-hint", text: "بتظهر فوق أصناف القسم في الصفحة الرئيسية." })
      ]),
      el("div", {}, [
        el("label", { className: "bonde-field-label", text: "صورة القسم ٢ (اختياري)" }),
        el("div", { className: "bonde-photo-pick" }, [
          photo2 ? el("img", { className: "bonde-photo-thumb", src: photo2, alt: "صورة القسم ٢" }) : null,
          photoPicker(function (dataUrl) {
            if (!dataUrl) { setMessage("الصورة دي ما اشتغلتش، جرب صورة تانية.", "error"); return; }
            state.pendingPhoto2 = dataUrl;
            render();
          }, photo2 ? "غيّر الصورة التانية" : "اختار صورة تانية"),
          photo2 ? (function () {
            var remove = el("button", { type: "button", className: "bonde-btn is-small is-danger", text: "شيل الصورة التانية" });
            remove.addEventListener("click", function () { state.pendingPhoto2 = ""; render(); });
            return remove;
          })() : null
        ]),
        el("span", { className: "bonde-field-hint", text: "لو حطيت صورة تانية، العميل بيسحب على صورة القسم ويشوف الاتنين، ومؤشر نقطتين بيبين إن فيه صورة تانية." })
      ]),
      el("div", {}, [
        el("label", { className: "bonde-field-label", text: "ظهور القسم للعملاء" }),
        el("label", { className: "bonde-check" }, [
          visibleBox,
          el("span", { text: "القسم ظاهر في المنيو للعملاء" })
        ]),
        el("span", { className: "bonde-field-hint", text: "لو شلت العلامة، القسم وأصنافه مش هيوصلوا للعملاء خالص — بيظهر في اللوحة بس." })
      ]),
      el("div", { className: "bonde-form-actions" }, [save, up, down])
    ]);
  }

  function moveCategory(index, delta) {
    var categories = state.data.categories || [];
    var target = index + delta;
    if (target < 0 || target >= categories.length) return;
    var order = categories.map(function (category) { return category.id; });
    var moved = order.splice(index, 1)[0];
    order.splice(target, 0, moved);
    if (state.busy) return;
    state.busy = true;
    api("/api/admin/categories", { action: "reorder", order: order })
      .then(function () {
        state.busy = false;
        var next = order.map(function (id) { return findCategory(id); }).filter(Boolean);
        state.data.categories = next;
        render();
      })
      .catch(function (error) {
        state.busy = false;
        setMessage(error.message, "error");
      });
  }

  function itemForm(item) {
    var isNew = !item;
    var draft = item || { name: "", description: "", price: "", available: 1 };
    var nameInput = el("input", { className: "bonde-input", type: "text", value: draft.name, maxlength: "80", placeholder: "مثال: بيتزا مارجريتا" });
    var descInput = el("input", { className: "bonde-input", type: "text", value: draft.description || "", maxlength: "160", placeholder: "وصف قصير (اختياري)" });
    var priceInput = el("input", { className: "bonde-input is-num", type: "number", inputmode: "numeric", min: "0", max: "100000", step: "1", value: draft.price === "" ? "" : String(draft.price) });
    var available = draft.available === 0 ? false : true;

    var availableRow = switchRow("متاح دلوقتي", available ? "بيظهر للعملاء في المنيو." : "مخفي عن العملاء بس محفوظ هنا.", available, function (next) {
      available = next;
      render();
    });

    var save = el("button", { type: "button", className: "bonde-btn is-primary is-small", text: isNew ? "أضف الصنف" : "احفظ التعديل" });
    save.addEventListener("click", function () {
      if (state.busy) return;
      var name = nameInput.value.trim();
      var price = Number(priceInput.value);
      if (!name) { setMessage("اسم الصنف مطلوب.", "error"); return; }
      if (!isFinite(price) || price < 0 || Math.round(price) !== price) {
        setMessage("اكتب السعر بالجنيه من غير كسور.", "error");
        return;
      }
      state.busy = true;
      render();
      api("/api/admin/items", {
        action: "save",
        id: item ? item.id : null,
        category_id: state.active,
        name: name,
        description: descInput.value.trim(),
        price: price,
        available: available ? 1 : 0
      }).then(function (data) {
        state.busy = false;
        state.editing = null;
        state.adding = false;
        setMessage(isNew ? "الصنف اتضاف." : "الصنف اتحدث.", "ok");
        applyItem(data.item);
      }).catch(function (error) {
        state.busy = false;
        setMessage(error.message, "error");
      });
    });

    var cancel = el("button", { type: "button", className: "bonde-btn is-small", text: "إلغاء" });
    cancel.addEventListener("click", function () {
      state.editing = null;
      state.adding = false;
      state.msg = null;
      render();
    });

    return el("div", { className: "bonde-form" }, [
      el("div", {}, [el("label", { className: "bonde-field-label", text: "اسم الصنف" }), nameInput]),
      el("div", {}, [el("label", { className: "bonde-field-label", text: "الوصف" }), descInput]),
      el("div", {}, [el("label", { className: "bonde-field-label", text: "السعر بالجنيه" }), priceInput]),
      availableRow,
      el("div", { className: "bonde-form-actions" }, [save, cancel])
    ]);
  }

  function applyItem(item) {
    if (!item) return;
    var category = findCategory(item.category_id);
    if (!category) return;
    var list = category.items || [];
    var found = false;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === item.id) { list[i] = item; found = true; break; }
    }
    if (!found) list.push(item);
    category.items = list;
    render();
  }

  function sizeOf(name) {
    var text = String(name || "");
    var match = text.match(/\s*\((وسط|كبير)\)\s*$/);
    if (!match) return null;
    return { size: match[1], base: text.slice(0, match.index).trim() };
  }

  function groupItems(items) {
    var order = [];
    var groups = {};
    (items || []).forEach(function (item) {
      var info = sizeOf(item.name);
      var key = info ? "b:" + info.base : "i:" + item.id;
      if (!groups[key]) {
        groups[key] = { key: key, base: info ? info.base : item.name, description: item.description || "", entries: [] };
        order.push(key);
      }
      groups[key].entries.push({ size: info ? info.size : "", item: item });
      if (!groups[key].description && item.description) groups[key].description = item.description;
    });
    var out = [];
    order.forEach(function (key) {
      var group = groups[key];
      var sizes = group.entries.map(function (entry) { return entry.size; });
      var isPair = group.entries.length === 2 && sizes.indexOf("وسط") >= 0 && sizes.indexOf("كبير") >= 0;
      if (isPair) {
        group.entries.sort(function (a, b) { return a.size === "وسط" ? -1 : 1; });
        out.push({ kind: "pair", key: group.key, base: group.base, description: group.description, entries: group.entries });
      } else {
        group.entries.forEach(function (entry) { out.push({ kind: "single", item: entry.item }); });
      }
    });
    return out;
  }

  function refreshMenu() {
    return api("/api/admin/menu").then(function (data) {
      state.data = data;
      if (!findCategory(state.active) && data.categories && data.categories.length) {
        state.active = data.categories[0].id;
      }
      render();
    }).catch(function () { render(); });
  }

  function pairForm(group) {
    var baseInput = el("input", { className: "bonde-input", type: "text", value: group.base, maxlength: "80" });
    var descInput = el("input", { className: "bonde-input", type: "text", value: group.description || "", maxlength: "160", placeholder: "وصف قصير (اختياري)" });
    var available = !group.entries.some(function (entry) { return !entry.item.available; });
    var availableRow = switchRow("متاح دلوقتي", available ? "بيظهر للعملاء في المنيو." : "مخفي عن العملاء بس محفوظ هنا.", available, function (next) {
      available = next;
      render();
    });

    var priceRows = group.entries.map(function (entry) {
      var input = el("input", { className: "bonde-input is-num", type: "number", inputmode: "numeric", min: "0", max: "100000", step: "1", value: String(entry.item.price) });
      var pending = state.pendingPhotos && state.pendingPhotos[entry.item.id];
      var current = pending || entry.item.photo || "";
      var preview = el("img", { className: "bonde-photo-thumb", src: current || "/assets/HN44V63T.webp", alt: "صورة مقاس " + entry.size });
      var picker = photoPicker(function (dataUrl) {
        if (!dataUrl) { setMessage("الصورة دي ما اشتغلتش، جرب صورة تانية.", "error"); return; }
        state.pendingPhotos[entry.item.id] = dataUrl;
        render();
      }, "صورة " + entry.size);
      return { entry: entry, input: input, preview: preview, picker: picker };
    });

    var save = el("button", { type: "button", className: "bonde-btn is-primary is-small", text: "احفظ المقاسين" });
    save.addEventListener("click", function () {
      if (state.busy) return;
      var base = baseInput.value.trim();
      var info = sizeOf(base);
      if (info) base = info.base;
      if (!base) { setMessage("اسم الصنف مطلوب.", "error"); return; }
      var prices = [];
      for (var i = 0; i < priceRows.length; i++) {
        var value = Number(priceRows[i].input.value);
        if (!isFinite(value) || value < 0 || Math.round(value) !== value) {
          setMessage("اكتب السعر بالجنيه من غير كسور.", "error");
          return;
        }
        prices.push(value);
      }
      state.busy = true;
      render();
      var chain = Promise.resolve();
      priceRows.forEach(function (row, index) {
        chain = chain.then(function () {
          return api("/api/admin/items", {
            action: "save",
            id: row.entry.item.id,
            category_id: state.active,
            name: base + " (" + row.entry.size + ")",
            description: descInput.value.trim(),
            price: prices[index],
            available: available ? 1 : 0,
            photo: (state.pendingPhotos && state.pendingPhotos[row.entry.item.id]) || row.entry.item.photo || null
          });
        });
      });
      chain.then(function () {
        state.busy = false;
        state.editing = null;
        state.pendingPhotos = {};
        setMessage("المقاسين والأسعار والصور اتحفظوا.", "ok");
        refreshMenu();
      }).catch(function (error) {
        state.busy = false;
        setMessage(error.message, "error");
        refreshMenu();
      });
    });

    var cancel = el("button", { type: "button", className: "bonde-btn is-small", text: "إلغاء" });
    cancel.addEventListener("click", function () { state.editing = null; state.msg = null; state.pendingPhotos = {}; render(); });

    return el("div", { className: "bonde-form" }, [
      el("div", {}, [el("label", { className: "bonde-field-label", text: "اسم الصنف" }), baseInput]),
      el("div", {}, [el("label", { className: "bonde-field-label", text: "الوصف" }), descInput]),
      el("div", {}, [
        el("label", { className: "bonde-field-label", text: "الأسعار وصورة كل مقاس" }),
        el("div", { className: "bonde-size-prices" }, priceRows.map(function (row) {
          return el("div", { className: "bonde-size-price" }, [
            el("span", { className: "bonde-size-label", text: row.entry.size }),
            row.input,
            row.preview,
            row.picker
          ]);
        })),
        el("span", { className: "bonde-field-hint", text: "صورة المقاس بتظهر للعميل فوق المنيو لما يختار المقاس ده." })
      ]),
      availableRow,
      el("div", { className: "bonde-form-actions" }, [save, cancel])
    ]);
  }

  function pairRow(group) {
    if (state.editing === group.key) {
      return el("div", { className: "bonde-row" }, [el("div", { className: "bonde-row-main" }, [pairForm(group)])]);
    }
    var edit = el("button", { type: "button", className: "bonde-btn is-small", text: "تعديل" });
    edit.addEventListener("click", function () { state.editing = group.key; state.adding = false; state.msg = null; render(); });
    var remove = el("button", { type: "button", className: "bonde-btn is-small is-danger", text: "حذف" });
    remove.addEventListener("click", function () {
      if (!window.confirm("تحذف " + group.base + " بكل مقاساته؟")) return;
      state.busy = true;
      render();
      var chain = Promise.resolve();
      group.entries.forEach(function (entry) {
        chain = chain.then(function () { return api("/api/admin/items", { action: "delete", id: entry.item.id }); });
      });
      chain.then(function () {
        state.busy = false;
        setMessage("الصنف اتحذف بكل مقاساته.", "ok");
        refreshMenu();
      }).catch(function (error) {
        state.busy = false;
        setMessage(error.message, "error");
        refreshMenu();
      });
    });
    var anyOff = group.entries.some(function (entry) { return !entry.item.available; });
    var toggle = el("button", { type: "button", className: "bonde-btn is-small" + (anyOff ? " is-primary" : ""), text: anyOff ? "متاح" : "خلص" });
    toggle.addEventListener("click", function () {
      if (state.busy) return;
      state.busy = true;
      var next = anyOff ? 1 : 0;
      var chain = Promise.resolve();
      group.entries.forEach(function (entry) {
        chain = chain.then(function () {
          return api("/api/admin/items", {
            action: "save",
            id: entry.item.id,
            category_id: entry.item.category_id,
            name: entry.item.name,
            description: entry.item.description || "",
            price: entry.item.price,
            available: next
          });
        });
      });
      chain.then(function () {
        state.busy = false;
        setMessage(next ? "الصنف رجع متاح." : "الصنف اتقفل بكل مقاساته: العملاء هيشوفوه بس مش هيقدروا يطلبوه.", "ok");
        refreshMenu();
      }).catch(function (error) {
        state.busy = false;
        setMessage(error.message, "error");
        refreshMenu();
      });
    });
    var prices = [];
    group.entries.forEach(function (entry, index) {
      if (index) prices.push(el("span", { text: " · " }));
      prices.push(el("span", { text: entry.size + " " + money(entry.item.price) }));
    });
    return el("div", { className: "bonde-row" + (anyOff ? " is-off" : ""), "data-sort-id": group.entries.map(function (entry) { return entry.item.id; }).join(",") }, [
      el("div", { className: "bonde-row-main" }, [
        el("div", { className: "bonde-row-name", text: group.base }),
        group.description ? el("div", { className: "bonde-row-sub", text: group.description }) : null,
        el("div", { className: "bonde-row-price" }, prices)
      ]),
      el("div", { className: "bonde-row-actions" }, [toggle, edit, remove])
    ]);
  }

  function itemRow(item) {
    if (state.editing === item.id) {
      return el("div", { className: "bonde-row" }, [el("div", { className: "bonde-row-main" }, [itemForm(item)])]);
    }
    var edit = el("button", { type: "button", className: "bonde-btn is-small", text: "تعديل" });
    edit.addEventListener("click", function () { state.editing = item.id; state.adding = false; state.msg = null; render(); });
    var remove = el("button", { type: "button", className: "bonde-btn is-small is-danger", text: "حذف" });
    remove.addEventListener("click", function () {
      if (!window.confirm("تحذف " + item.name + "؟")) return;
      api("/api/admin/items", { action: "delete", id: item.id })
        .then(function () {
          var category = findCategory(item.category_id);
          if (category) category.items = category.items.filter(function (row) { return row.id !== item.id; });
          setMessage("الصنف اتحذف.", "ok");
        })
        .catch(function (error) { setMessage(error.message, "error"); });
    });

    var toggle = el("button", {
      type: "button",
      className: "bonde-btn is-small" + (item.available ? "" : " is-primary"),
      text: item.available ? "خلص" : "متاح"
    });
    toggle.addEventListener("click", function () {
      if (state.busy) return;
      state.busy = true;
      toggle.disabled = true;
      api("/api/admin/items", {
        action: "save",
        id: item.id,
        category_id: item.category_id,
        name: item.name,
        description: item.description || "",
        price: item.price,
        available: item.available ? 0 : 1
      }).then(function () {
        state.busy = false;
        item.available = item.available ? 0 : 1;
        setMessage(item.available ? "الصنف رجع متاح." : "الصنف اتقفل: العملاء هيشوفوه بس مش هيقدروا يطلبوه.", "ok");
        render();
      }).catch(function (error) {
        state.busy = false;
        toggle.disabled = false;
        setMessage(error.message, "error");
      });
    });

    return el("div", { className: "bonde-row" + (item.available ? "" : " is-off"), "data-sort-id": item.id }, [
      el("div", { className: "bonde-row-main" }, [
        el("div", { className: "bonde-row-name", text: item.name }),
        item.description ? el("div", { className: "bonde-row-sub", text: item.description }) : null,
        el("div", { className: "bonde-row-price", text: money(item.price) })
      ]),
      el("div", { className: "bonde-row-actions" }, [toggle, edit, remove])
    ]);
  }

  // سحب بالضغط المطول لترتيب الأصناف (زي تطبيق الجارحي).
  function enableDragSort(listNode, onOrder) {
    var pressTimer = null;
    var dragging = null;
    var startY = 0;
    function clearPress() {
      if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; }
    }
    function finish() {
      clearPress();
      if (!dragging) return;
      dragging.classList.remove("is-dragging");
      dragging = null;
      var ids = [];
      Array.prototype.forEach.call(listNode.querySelectorAll("[data-sort-id]"), function (node) {
        String(node.getAttribute("data-sort-id") || "").split(",").forEach(function (id) {
          if (id) ids.push(id);
        });
      });
      if (ids.length) onOrder(ids);
    }
    Array.prototype.forEach.call(listNode.querySelectorAll("[data-sort-id]"), function (row) {
      row.addEventListener("pointerdown", function (event) {
        if (event.target.closest && event.target.closest("button, input, textarea, select, a")) return;
        startY = event.clientY;
        clearPress();
        pressTimer = setTimeout(function () {
          dragging = row;
          row.classList.add("is-dragging");
        }, 420);
      });
      row.addEventListener("pointermove", function (event) {
        if (dragging !== row) {
          if (Math.abs(event.clientY - startY) > 10) clearPress();
          return;
        }
        event.preventDefault();
        var over = document.elementFromPoint(event.clientX, event.clientY);
        var target = over && over.closest ? over.closest("[data-sort-id]") : null;
        if (!target || target === dragging || target.parentNode !== listNode) return;
        var rect = target.getBoundingClientRect();
        if (event.clientY < rect.top + rect.height / 2) listNode.insertBefore(dragging, target);
        else listNode.insertBefore(dragging, target.nextSibling);
      });
      ["pointerup", "pointercancel"].forEach(function (type) {
        row.addEventListener(type, finish);
      });
    });
  }

  function saveItemOrder(ids) {
    api("/api/admin/items", { action: "reorder", order: ids })
      .then(function () { setMessage("الترتيب اتحفظ.", "ok"); refreshMenu(); })
      .catch(function (error) { setMessage(error.message, "error"); refreshMenu(); });
  }

  function beep() {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      var ctx = new Ctx();
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = 880;
      gain.gain.value = 0.18;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      setTimeout(function () { osc.stop(); ctx.close(); }, 420);
    } catch (error) { /* ignore */ }
  }

  function announceNewOrders(count) {
    beep();
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    try {
      new Notification("طلب جديد على بونتي", {
        body: count === 1 ? "في طلب جديد مستني يتجهز." : "في " + count + " طلبات جديدة مستنية.",
        icon: "/icon-192.png",
        tag: "bonde-orders"
      });
    } catch (error) { /* ignore */ }
  }

  function pollOrders() {
    if (!state.user) return;
    api("/api/admin/orders").then(function (data) {
      var fresh = Number(data.fresh) || 0;
      if (state.freshSeen !== null && fresh > state.freshSeen) {
        announceNewOrders(fresh - state.freshSeen);
      }
      state.freshSeen = fresh;
      state.orders = data.orders || state.orders;
      if (state.view === "orders") render();
    }).catch(function () { /* الشبكة قطعت، بنجرب تاني */ });
  }

  function menuView() {
    var category = findCategory(state.active);
    var items = category ? (category.items || []) : [];
    var rows = groupItems(items).map(function (row) {
      return row.kind === "pair" ? pairRow(row) : itemRow(row.item);
    });
    if (!rows.length) {
      rows.push(el("p", { className: "bonde-field-hint", text: "مفيش أصناف في القسم ده. ضيف أول صنف." }));
    }
    if (state.adding) rows.push(el("div", { className: "bonde-row" }, [el("div", { className: "bonde-row-main" }, [itemForm(null)])]));

    var add = el("button", { type: "button", className: "bonde-btn is-primary is-small", text: "ضيف صنف جديد" });
    add.addEventListener("click", function () { state.adding = true; state.editing = null; state.catEdit = false; state.msg = null; render(); });

    var list = el("div", { className: "bonde-sortable" }, rows);
    setTimeout(function () { if (list.isConnected) enableDragSort(list, saveItemOrder); }, 0);

    return el("section", { className: "file-group" }, [
      el("h2", { className: "file-group-heading", text: "المنيو والأسعار" }),
      categoryBar(),
      state.catEdit ? categoryEditor() : null,
      list,
      rows.length ? el("span", { className: "bonde-field-hint", text: "اضغط مطول على الصنف واسحبه فوق أو تحت عشان ترتب المنيو." }) : null,
      state.adding ? null : add
    ]);
  }

  function kindLabel(kind) {
    if (kind === "item") return "صنف عليه خصم";
    if (kind === "bundle") return "باقة";
    return "إعلان رئيسي";
  }

  function offerForm(offer) {
    var isNew = !offer;
    var draft = offer || { title: "", body: "", kind: "headline", price: null, old_price: null, active: 1 };
    var kind = draft.kind || "headline";
    var active = draft.active === 0 ? false : true;

    var titleInput = el("input", { className: "bonde-input", type: "text", value: draft.title || "", maxlength: "80", placeholder: "مثال: عرض الجمعة" });
    var bodyInput = el("input", { className: "bonde-input", type: "text", value: draft.body || "", maxlength: "200", placeholder: "تفاصيل العرض (اختياري)" });
    var priceInput = el("input", { className: "bonde-input is-num", type: "number", inputmode: "numeric", min: "0", step: "1", value: draft.price === null || draft.price === undefined ? "" : String(draft.price) });
    var oldInput = el("input", { className: "bonde-input is-num", type: "number", inputmode: "numeric", min: "0", step: "1", value: draft.old_price === null || draft.old_price === undefined ? "" : String(draft.old_price) });

    var kinds = el("div", { className: "bonde-chipbar" }, ["headline", "item", "bundle"].map(function (value) {
      return el("button", {
        type: "button", className: "bonde-chip", "aria-pressed": kind === value ? "true" : "false",
        text: kindLabel(value), onclick: function () { kind = value; render(); }
      });
    }));

    var activeRow = switchRow("ظاهر على الموقع", active ? "العرض بيظهر دلوقتي للعملاء." : "محفوظ بس مخفي.", active, function (next) {
      active = next;
      render();
    });

    var save = el("button", { type: "button", className: "bonde-btn is-primary is-small", text: isNew ? "أضف العرض" : "احفظ العرض" });
    save.addEventListener("click", function () {
      if (state.busy) return;
      if (!titleInput.value.trim()) { setMessage("اكتب عنوان العرض.", "error"); return; }
      state.busy = true;
      render();
      api("/api/admin/offers", {
        action: "save",
        id: offer ? offer.id : null,
        title: titleInput.value.trim(),
        body: bodyInput.value.trim(),
        kind: kind,
        price: priceInput.value === "" ? null : Number(priceInput.value),
        old_price: oldInput.value === "" ? null : Number(oldInput.value),
        active: active ? 1 : 0
      }).then(function (data) {
        state.busy = false;
        state.editingOffer = null;
        state.addingOffer = false;
        applyOffer(data.offer);
        setMessage(isNew ? "العرض اتضاف." : "العرض اتحدث.", "ok");
      }).catch(function (error) {
        state.busy = false;
        setMessage(error.message, "error");
      });
    });

    var cancel = el("button", { type: "button", className: "bonde-btn is-small", text: "إلغاء" });
    cancel.addEventListener("click", function () {
      state.editingOffer = null;
      state.addingOffer = false;
      state.msg = null;
      render();
    });

    return el("div", { className: "bonde-form" }, [
      el("div", {}, [el("label", { className: "bonde-field-label", text: "نوع العرض" }), kinds]),
      el("div", {}, [el("label", { className: "bonde-field-label", text: "العنوان" }), titleInput]),
      el("div", {}, [el("label", { className: "bonde-field-label", text: "التفاصيل" }), bodyInput]),
      el("div", { className: "bonde-photo-pick" }, [
        el("div", {}, [el("label", { className: "bonde-field-label", text: "السعر بعد الخصم" }), priceInput]),
        el("div", {}, [el("label", { className: "bonde-field-label", text: "السعر قبل الخصم" }), oldInput])
      ]),
      activeRow,
      el("div", { className: "bonde-form-actions" }, [save, cancel])
    ]);
  }

  function applyOffer(offer) {
    if (!offer) return;
    var list = state.data.offers || [];
    var found = false;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === offer.id) { list[i] = offer; found = true; break; }
    }
    if (!found) list.push(offer);
    state.data.offers = list;
    render();
  }

  function offerRow(offer) {
    if (state.editingOffer === offer.id) {
      return el("div", { className: "bonde-row" }, [el("div", { className: "bonde-row-main" }, [offerForm(offer)])]);
    }
    var edit = el("button", { type: "button", className: "bonde-btn is-small", text: "تعديل" });
    edit.addEventListener("click", function () { state.editingOffer = offer.id; state.addingOffer = false; state.msg = null; render(); });
    var remove = el("button", { type: "button", className: "bonde-btn is-small is-danger", text: "حذف" });
    remove.addEventListener("click", function () {
      if (!window.confirm("تحذف العرض " + offer.title + "؟")) return;
      api("/api/admin/offers", { action: "delete", id: offer.id })
        .then(function () {
          state.data.offers = (state.data.offers || []).filter(function (row) { return row.id !== offer.id; });
          setMessage("العرض اتحذف.", "ok");
        })
        .catch(function (error) { setMessage(error.message, "error"); });
    });

    var bits = [el("div", { className: "bonde-row-name", text: offer.title })];
    if (offer.body) bits.push(el("div", { className: "bonde-row-sub", text: offer.body }));
    var prices = [];
    if (offer.price !== null && offer.price !== undefined) prices.push(money(offer.price));
    if (offer.old_price !== null && offer.old_price !== undefined) prices.push("بدل " + money(offer.old_price));
    bits.push(el("div", { className: "bonde-row-sub", text: [kindLabel(offer.kind)].concat(prices).join(" · ") }));

    return el("div", { className: "bonde-row" + (offer.active ? "" : " is-off") }, [
      el("div", { className: "bonde-row-main" }, bits),
      el("div", { className: "bonde-row-actions" }, [edit, remove])
    ]);
  }

  function offersView() {
    var offers = (state.data && state.data.offers) || [];
    var rows = offers.map(offerRow);
    if (!rows.length) {
      rows.push(el("p", { className: "bonde-field-hint", text: "مفيش عروض. ضيف عرض يظهر فوق المنيو في الموقع." }));
    }
    if (state.addingOffer) {
      rows.push(el("div", { className: "bonde-row" }, [el("div", { className: "bonde-row-main" }, [offerForm(null)])]));
    }

    var add = el("button", { type: "button", className: "bonde-btn is-primary is-small", text: "ضيف عرض جديد" });
    add.addEventListener("click", function () {
      state.addingOffer = true;
      state.editingOffer = null;
      state.msg = null;
      render();
    });

    return el("section", { className: "file-group" }, [
      el("h2", { className: "file-group-heading", text: "العروض" }),
      el("p", { className: "bonde-field-hint", text: "العرض اللي بتضيفه بيظهر فوق المنيو في الصفحة الرئيسية على طول." }),
      el("div", {}, rows),
      state.addingOffer ? null : add
    ]);
  }

  function loadOrders() {
    state.ordersBusy = true;
    api("/api/admin/orders")
      .then(function (data) {
        state.ordersBusy = false;
        state.orders = data.orders || [];
        render();
      })
      .catch(function (error) {
        state.ordersBusy = false;
        state.orders = state.orders || [];
        setMessage(error.message, "error");
      });
  }

  function formatWhen(value) {
    try {
      var date = new Date(value);
      return date.toLocaleDateString("ar-EG", { day: "numeric", month: "long" }) + " · " +
        date.toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" });
    } catch (error) {
      return value;
    }
  }

  var ORDER_STATUS = { pending: "طلب مبدئي", new: "جديد", preparing: "بيتجهز", ready: "جاهز", on_the_way: "في الطريق", done: "تم" };
  var ORDER_TYPE = { delivery: "توصيل", pickup: "استلام", dinein: "في المطعم" };

  function statusOptions(fulfillment) {
    return fulfillment === "delivery"
      ? ["new", "preparing", "on_the_way", "done"]
      : ["new", "preparing", "ready", "done"];
  }

  function setOrderStatus(order, status) {
    api("/api/admin/orders", { action: "status", id: order.id, status: status })
      .then(function () {
        order.status = status;
        order.history = (order.history || []).concat([{ status: status, at: new Date().toISOString() }]);
        render();
      })
      .catch(function (error) { setMessage(error.message, "error"); });
  }

  function dayKeyOf(value) {
    try {
      return new Date(value).toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
    } catch (error) { return ""; }
  }

  function timeOf(value) {
    try {
      return new Date(value).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Cairo" });
    } catch (error) { return ""; }
  }

  function dayLabel(key) {
    if (key === dayKeyOf(new Date().toISOString())) return "النهارده";
    if (key === dayKeyOf(new Date(Date.now() - 86400000).toISOString())) return "أمس";
    try {
      return new Date(key + "T12:00:00").toLocaleDateString("ar-EG", { day: "numeric", month: "long" });
    } catch (error) { return key; }
  }

  function orderCard(order) {
    var deleted = !!order.deleted_at;
    var done = order.status === "done";
    var pending = order.status === "pending";
    var fulfillment = order.fulfillment || "delivery";
    var shortId = String(order.id).slice(-6).toUpperCase();

    var bits = [
      el("div", { className: "bonde-row-name bonde-order-head" }, [
        el("span", { className: "bonde-order-id", text: "#" + shortId }),
        el("span", { className: "bonde-order-time", text: timeOf(order.created_at) }),
        el("span", { className: "bonde-tag", "data-status": order.status, text: ORDER_STATUS[order.status] || order.status }),
        fulfillment === "delivery" ? null : el("span", { className: "bonde-tag", text: ORDER_TYPE[fulfillment] || fulfillment }),
        order.source === "cashier" ? el("span", { className: "bonde-tag", text: "كاشير" }) : null,
        deleted ? el("span", { className: "bonde-tag", text: "محذوف" }) : null
      ])
    ];

    if (deleted) {
      bits.push(el("div", { className: "bonde-row-sub", text: "اتحذف " + formatWhen(order.deleted_at) + (order.deleted_by ? " · " + order.deleted_by : "") }));
    }

    if (order.customer_name || order.customer_phone) {
      bits.push(el("div", { className: "bonde-row-sub" }, [
        order.customer_name ? el("span", { text: order.customer_name }) : null,
        order.customer_name && order.customer_phone ? el("span", { text: " · " }) : null,
        order.customer_phone
          ? el("a", { className: "file-link", href: "tel:" + order.customer_phone, text: order.customer_phone })
          : null
      ]));
    }

    var items = order.items || [];
    if (items.length) {
      bits.push(el("div", { className: "bonde-row-sub" }, items.map(function (line) {
        return el("div", { text: line.qty + " × " + line.name });
      })));
    }

    var extra = [];
    if (fulfillment === "delivery" && order.area) {
      extra.push(order.area + (order.delivery_fee ? " · التوصيل " + money(order.delivery_fee) : ""));
    }
    if (fulfillment === "delivery" && order.address) extra.push(order.address);
    if (order.note) extra.push("ملاحظة: " + order.note);
    if (extra.length) {
      bits.push(el("div", { className: "bonde-row-sub" }, extra.map(function (line) {
        return el("div", { text: line });
      })));
    }

    bits.push(el("div", { className: "bonde-order-total" }, [
      el("span", { text: "الإجمالي " }),
      el("b", { text: money(order.total) })
    ]));

    var control;
    if (deleted) {
      control = null;
    } else if (pending) {
      control = el("button", { type: "button", className: "bonde-btn is-primary is-small", text: "تأكيد الطلب" });
      control.addEventListener("click", function () {
        control.disabled = true;
        api("/api/admin/orders", { action: "confirm", id: order.id })
          .then(function (data) {
            order.status = "new";
            order.history = (order.history || []).concat([{ status: "new", at: new Date().toISOString() }]);
            setMessage(data.points ? "الطلب اتأكد، واتحسب للعميل " + data.points + " نقطة." : "الطلب اتأكد.", "ok");
          })
          .catch(function (error) {
            control.disabled = false;
            setMessage(error.message, "error");
          });
      });
    } else {
      control = el("select", { className: "bonde-select", "aria-label": "حالة الطلب" },
        statusOptions(fulfillment).map(function (value) {
          return el("option", { value: value, text: ORDER_STATUS[value] });
        }));
      control.value = order.status;
      control.addEventListener("change", function () { setOrderStatus(order, control.value); });
    }

    var remove = null;
    if (!deleted) {
      remove = el("button", { type: "button", className: "bonde-btn is-small is-danger", text: "حذف" });
      remove.addEventListener("click", function () {
        if (!window.confirm("تحذف الطلب ده؟ هيختفي من عند العميل ومن الأرقام، ويفضل محفوظ هنا في «طلبات محذوفة».")) return;
        api("/api/admin/orders", { action: "delete", id: order.id })
          .then(function (data) {
            order.deleted_at = (data && data.deleted_at) || new Date().toISOString();
            order.deleted_by = (data && data.deleted_by) || "";
            setMessage("الطلب اتحذف من عند العميل، ولسه محفوظ تحت «طلبات محذوفة».", "ok");
            render();
          })
          .catch(function (error) { setMessage(error.message, "error"); });
      });
    }

    var printBtn = el("a", {
      className: "bonde-btn is-small",
      href: "/ticket?id=" + encodeURIComponent(order.id),
      target: "_blank",
      rel: "noopener",
      text: "تذكرة المطبخ"
    });

    return el("div", { className: "bonde-row is-order" + (done || deleted ? " is-done" : "") }, [
      el("div", { className: "bonde-row-main" }, bits),
      el("div", { className: "bonde-order-actions" }, [control, printBtn, remove].filter(Boolean))
    ]);
  }

  function ordersView() {
    var refresh = el("button", { type: "button", className: "bonde-btn is-small", text: state.ordersBusy ? "بيجيب..." : "تحديث" });
    refresh.addEventListener("click", function () { loadOrders(); });

    var all = (state.orders || []).slice().sort(function (a, b) {
      return new Date(b.created_at) - new Date(a.created_at);
    });
    var deletedOrders = all.filter(function (order) { return !!order.deleted_at; });
    var list = all.filter(function (order) { return !order.deleted_at; });
    var todayKey = dayKeyOf(new Date().toISOString());
    var todayOrders = list.filter(function (order) { return dayKeyOf(order.created_at) === todayKey; });
    var olderOrders = list.filter(function (order) { return dayKeyOf(order.created_at) !== todayKey; });
    var todaySum = todayOrders.reduce(function (total, order) { return total + (Number(order.total) || 0); }, 0);

    var body;
    if (!state.orders) {
      body = el("p", { className: "bonde-loading", text: "بنجيب الطلبات..." });
      if (!state.ordersBusy) loadOrders();
    } else {
      var nodes = [];
      nodes.push(el("div", { className: "bonde-order-day", text: "النهارده" }));
      if (todayOrders.length) {
        nodes.push(el("div", { className: "bonde-orders-sum", text: todayOrders.length + " طلب · " + money(todaySum) }));
        todayOrders.forEach(function (order) { nodes.push(orderCard(order)); });
      } else {
        nodes.push(el("p", { className: "bonde-field-hint", text: "مفيش طلبات النهارده لسه. أول ما عميل يأكد طلب هيظهر هنا." }));
      }
      var lastDay = todayKey;
      olderOrders.forEach(function (order) {
        var key = dayKeyOf(order.created_at);
        if (key !== lastDay) {
          nodes.push(el("div", { className: "bonde-order-day", text: dayLabel(key) }));
          lastDay = key;
        }
        nodes.push(orderCard(order));
      });
      if (deletedOrders.length) {
        nodes.push(el("div", { className: "bonde-order-day", text: "طلبات محذوفة" }));
        nodes.push(el("p", { className: "bonde-field-hint", text: "مش ظاهرة للعميل ومش محسوبة في أرقام النهارده. لسه محفوظة هنا عندك." }));
        deletedOrders.forEach(function (order) { nodes.push(orderCard(order)); });
      }
      body = el("div", {}, nodes);
    }

    return el("section", { className: "file-group" }, [
      el("h2", { className: "file-group-heading", text: "الطلبات" }),
      body,
      el("div", { className: "bonde-actions" }, [refresh])
    ]);
  }

  function loadComplaints() {
    state.complaintsBusy = true;
    api("/api/admin/complaints")
      .then(function (data) {
        state.complaintsBusy = false;
        state.complaints = data.complaints || [];
        render();
      })
      .catch(function (error) {
        state.complaintsBusy = false;
        state.complaints = state.complaints || [];
        setMessage(error.message, "error");
      });
  }

  function complaintCard(row) {
    var done = row.status === "done";
    var bits = [
      el("div", { className: "bonde-row-name bonde-order-head" }, [
        el("span", { text: formatWhen(row.created_at) }),
        done ? el("span", { className: "bonde-tag", text: "تم الرد" }) : el("span", { className: "bonde-tag", "data-status": "new", text: "جديدة" })
      ]),
      el("div", { className: "bonde-row-sub", text: row.message })
    ];
    if (row.name || row.phone) {
      bits.push(el("div", { className: "bonde-row-sub" }, [
        row.name ? el("span", { text: row.name }) : null,
        row.name && row.phone ? el("span", { text: " · " }) : null,
        row.phone ? el("a", { className: "file-link", href: "tel:" + row.phone, text: row.phone }) : null
      ]));
    }
    if (row.order_id) bits.push(el("div", { className: "bonde-row-sub", text: "رقم الطلب: " + row.order_id }));

    var toggle = el("button", { type: "button", className: "bonde-btn is-small" + (done ? "" : " is-primary"), text: done ? "رجّعها جديدة" : "تم" });
    toggle.addEventListener("click", function () {
      api("/api/admin/complaints", { action: "status", id: row.id, status: done ? "new" : "done" })
        .then(function () { row.status = done ? "new" : "done"; render(); })
        .catch(function (error) { setMessage(error.message, "error"); });
    });

    var remove = el("button", { type: "button", className: "bonde-btn is-small is-danger", text: "حذف" });
    remove.addEventListener("click", function () {
      if (!window.confirm("تحذف الشكوى دي؟")) return;
      api("/api/admin/complaints", { action: "delete", id: row.id })
        .then(function () {
          state.complaints = (state.complaints || []).filter(function (item) { return item.id !== row.id; });
          render();
        })
        .catch(function (error) { setMessage(error.message, "error"); });
    });

    var printBtn = el("a", {
      className: "bonde-btn is-small",
      href: "/ticket?id=" + encodeURIComponent(order.id),
      target: "_blank",
      rel: "noopener",
      text: "تذكرة المطبخ"
    });

    return el("div", { className: "bonde-row" + (done ? " is-done" : "") }, [
      el("div", { className: "bonde-row-main" }, bits),
      el("div", { className: "bonde-actions" }, [toggle, remove])
    ]);
  }

  function complaintsView() {
    var refresh = el("button", { type: "button", className: "bonde-btn is-small", text: state.complaintsBusy ? "بيجيب..." : "تحديث" });
    refresh.addEventListener("click", function () { loadComplaints(); });

    var body;
    if (!state.complaints) {
      body = el("p", { className: "bonde-loading", text: "بنجيب الشكاوى..." });
      if (!state.complaintsBusy) loadComplaints();
    } else if (!state.complaints.length) {
      body = el("p", { className: "bonde-field-hint", text: "مفيش شكاوى لسه." });
    } else {
      body = el("div", {}, state.complaints.map(complaintCard));
    }

    return el("section", { className: "file-group" }, [
      el("h2", { className: "file-group-heading", text: "الشكاوى" }),
      el("p", { className: "bonde-field-hint", text: "أي شكوى أو ملاحظة بيبعتوها العملاء من صفحة حسابهم بتظهر هنا." }),
      body,
      el("div", { className: "bonde-actions" }, [refresh])
    ]);
  }

  function areasEditor() {
    var settings = (state.data && state.data.settings) || {};
    if (!state.areasDraft) {
      state.areasDraft = (settings.areas || []).map(function (area) {
        return { name: area.name, fee: area.fee, lat: area.lat, lng: area.lng, radius_km: area.radius_km };
      });
    }
    var draft = state.areasDraft;
    var rows = draft.map(function (area, index) {
      var nameInput = el("input", { className: "bonde-input", type: "text", value: area.name || "", placeholder: "اسم المنطقة", maxlength: "40" });
      nameInput.addEventListener("input", function () { area.name = nameInput.value; });
      var feeInput = el("input", { className: "bonde-input is-num", type: "number", inputmode: "numeric", min: "0", step: "1", value: area.fee === null || area.fee === undefined ? "" : String(area.fee), placeholder: "الرسوم" });
      feeInput.addEventListener("input", function () { area.fee = feeInput.value === "" ? null : Number(feeInput.value); });
      var loc = el("button", { type: "button", className: "bonde-btn is-small", text: area.lat ? "الموقع متسجل" : "حدد الموقع" });
      loc.addEventListener("click", function () {
        if (!navigator.geolocation) { setMessage("الموبايل مش بيدعم تحديد الموقع.", "error"); return; }
        loc.textContent = "بنجيب الموقع...";
        navigator.geolocation.getCurrentPosition(function (position) {
          area.lat = Number(position.coords.latitude.toFixed(6));
          area.lng = Number(position.coords.longitude.toFixed(6));
          if (!area.radius_km) area.radius_km = 1.2;
          setMessage("موقع " + (area.name || "المنطقة") + " اتسجل. العميل هيتعرف عليها من الموقع.", "ok");
          render();
        }, function () {
          loc.textContent = "حدد الموقع";
          setMessage("مقدرناش نجيب الموقع. جرب وانت واقف في المنطقة.", "error");
        }, { enableHighAccuracy: true, timeout: 10000 });
      });
      var del = el("button", { type: "button", className: "bonde-btn is-small is-danger", text: "حذف" });
      del.addEventListener("click", function () { draft.splice(index, 1); render(); });
      return el("div", { className: "bonde-area-row" }, [nameInput, feeInput, loc, del]);
    });

    var add = el("button", { type: "button", className: "bonde-btn is-small", text: "أضف منطقة" });
    add.addEventListener("click", function () { draft.push({ name: "", fee: null, lat: null, lng: null, radius_km: 1.2 }); render(); });

    var save = el("button", { type: "button", className: "bonde-btn is-primary is-small", text: "احفظ المناطق" });
    save.addEventListener("click", function () {
      if (state.busy) return;
      var clean = draft.filter(function (area) { return String(area.name || "").trim(); });
      for (var i = 0; i < clean.length; i += 1) {
        var fee = clean[i].fee;
        if (fee !== null && (!isFinite(fee) || fee < 0 || Math.round(fee) !== fee)) {
          setMessage("رسوم " + clean[i].name + " لازم تكون رقم صحيح.", "error");
          return;
        }
      }
      state.busy = true;
      render();
      api("/api/admin/settings", { areas_json: clean }).then(function (data) {
        state.busy = false;
        state.data.settings = Object.assign({}, state.data.settings, data.settings);
        state.areasDraft = null;
        setMessage("مناطق التوصيل اتحفظت.", "ok");
      }).catch(function (error) {
        state.busy = false;
        setMessage(error.message, "error");
      });
    });

    return el("div", {}, [
      rows.length ? el("div", { className: "bonde-areas" }, rows) : el("p", { className: "bonde-field-hint", text: "مفيش مناطق لسه. ضيف المنطقة ورسومها." }),
      el("div", { className: "bonde-form-actions" }, [add, save]),
      el("span", { className: "bonde-field-hint", text: "الرسوم بتتحسب للعميل على حسب المنطقة اللي يختارها. سيب الرسوم فاضية لو المطعم بيحددها بنفسه، وبكده العميل بيطلب والرسوم بتتحدد معاه." })
    ]);
  }

  function urlBase64ToUint8Array(base64String) {
    var padding = "=".repeat((4 - (base64String.length % 4)) % 4);
    var base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
    var raw = window.atob(base64);
    var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
    return out;
  }

  function loadPush() {
    api("/api/admin/push").then(function (info) {
      state.push = {
        supported: !!info.public_key,
        devices: Number(info.devices) || 0,
        permission: ("Notification" in window) ? Notification.permission : "unsupported"
      };
      render();
    }).catch(function () { /* مش مشكلة، الزرار هيفضل ظاهر */ });
  }

  function enablePush() {
    if (state.pushBusy) return;
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      setMessage("المتصفح ده مش بيدعم إشعارات الموبايل. افتح اللوحة من كروم على أندرويد أو من أيقونة التطبيق.", "error");
      return;
    }
    state.pushBusy = true;
    render();
    var registration;
    navigator.serviceWorker.register("/sw.js")
      .then(function (reg) { return navigator.serviceWorker.ready.then(function () { return reg; }); })
      .then(function (reg) {
        registration = reg;
        return Notification.requestPermission();
      })
      .then(function (permission) {
        if (permission !== "granted") throw new Error("الإشعارات مقفولة من إعدادات المتصفح. افتحها وارجع جرب.");
        return api("/api/admin/push");
      })
      .then(function (info) {
        if (!info.public_key) throw new Error("الإشعارات لسه مش متظبطة على السيرفر.");
        return registration.pushManager.getSubscription().then(function (existing) {
          if (existing) return existing;
          return registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(info.public_key)
          });
        });
      })
      .then(function (subscription) {
        return api("/api/admin/push", { action: "subscribe", subscription: subscription.toJSON() });
      })
      .then(function (data) {
        state.pushBusy = false;
        state.push = { supported: true, devices: Number(data.devices) || 1, permission: "granted" };
        setMessage("الإشعارات شغالة على الجهاز ده. أي طلب جديد هيوصلك تنبيه حتى لو اللوحة مقفولة.", "ok");
        render();
      })
      .catch(function (error) {
        state.pushBusy = false;
        setMessage(error.message || "مقدرناش نشغل الإشعارات.", "error");
        render();
      });
  }

  function testPush() {
    api("/api/admin/push", { action: "test" }).then(function (data) {
      var result = data.result || {};
      if (result.sent) setMessage("بعتنا إشعار تجربة لـ" + result.sent + " جهاز.", "ok");
      else if (result.skipped === "no-subs") setMessage("مفيش جهاز مشترك لسه. شغّل الإشعارات من الموبايل الأول.", "error");
      else setMessage("الإشعارات مش متظبطة على السيرفر لسه.", "error");
    }).catch(function (error) { setMessage(error.message, "error"); });
  }

  function notifyButton() {
    var push = state.push || { supported: false, devices: 0, permission: "" };
    var on = push.permission === "granted" && push.devices > 0;
    var label = state.pushBusy ? "بنجهز الإشعارات..." : on ? "الإشعارات شغالة" : "شغّل إشعارات الطلبات";
    var button = el("button", {
      type: "button",
      className: "bonde-btn is-small" + (on ? "" : " is-primary"),
      text: label,
      disabled: state.pushBusy ? true : null
    });
    button.addEventListener("click", enablePush);
    var wrapper = el("div", { className: "bonde-actions" }, [button]);
    if (on) {
      var test = el("button", { type: "button", className: "bonde-btn is-small", text: "ابعت تجربة" });
      test.addEventListener("click", testPush);
      wrapper.appendChild(test);
      wrapper.appendChild(el("span", { className: "bonde-field-hint", text: "مشترك " + push.devices + " جهاز." }));
    }
    return wrapper;
  }

  function loadStaff() {
    if (state.staffBusy) return;
    state.staffBusy = true;
    api("/api/admin/staff")
      .then(function (data) {
        state.staffBusy = false;
        state.staff = (data && data.staff) || [];
        render();
      })
      .catch(function (error) {
        state.staffBusy = false;
        state.staff = [];
        setMessage(error.message, "error");
      });
  }

  function staffSection() {
    if (!state.staff && !state.staffBusy) loadStaff();
    var rows = state.staff || [];

    var nameInput = el("input", { className: "bonde-input", type: "text", maxlength: "60", placeholder: "اسم الكاشير" });
    var phoneInput = el("input", { className: "bonde-input", type: "tel", inputmode: "tel", maxlength: "20", placeholder: "01012345678" });
    var passInput = el("input", { className: "bonde-input", type: "password", autocomplete: "new-password", maxlength: "200", placeholder: "كلمة السر (٨ حروف على الأقل)" });

    var add = el("button", { type: "button", className: "bonde-btn is-primary is-small", text: "أضف كاشير" });
    add.addEventListener("click", function () {
      if (state.busy) return;
      state.busy = true;
      render();
      api("/api/admin/staff", {
        action: "create",
        name: nameInput.value.trim(),
        phone: phoneInput.value.trim(),
        password: passInput.value
      }).then(function (data) {
        state.busy = false;
        state.staff = [data.staff].concat(state.staff || []);
        setMessage("حساب الكاشير اتعمل. ادّيله رقمه وكلمة السر، وهيدخل من /cashier.", "ok");
      }).catch(function (error) {
        state.busy = false;
        setMessage(error.message, "error");
      });
    });

    var list = rows.length
      ? el("div", {}, rows.map(function (row) {
        var toggle = el("button", { type: "button", className: "bonde-btn is-small", text: row.disabled ? "فتح الحساب" : "قفل الحساب" });
        toggle.addEventListener("click", function () {
          if (state.busy) return;
          state.busy = true;
          render();
          api("/api/admin/staff", { action: row.disabled ? "enable" : "disable", id: row.id })
            .then(function () {
              state.busy = false;
              row.disabled = !row.disabled;
              setMessage(row.disabled ? "الحساب اتقفل." : "الحساب اتفتح.", "ok");
            })
            .catch(function (error) { state.busy = false; setMessage(error.message, "error"); });
        });
        var reset = el("button", { type: "button", className: "bonde-btn is-small", text: "كلمة سر جديدة" });
        reset.addEventListener("click", function () {
          var next = window.prompt("كلمة السر الجديدة للكاشير (٨ حروف على الأقل):");
          if (next === null) return;
          if (next.length < 8) { setMessage("كلمة السر لازم 8 حروف على الأقل.", "error"); return; }
          if (state.busy) return;
          state.busy = true;
          render();
          api("/api/admin/staff", { action: "password", id: row.id, password: next })
            .then(function () { state.busy = false; setMessage("كلمة السر اتغيرت. قولها للكاشير.", "ok"); })
            .catch(function (error) { state.busy = false; setMessage(error.message, "error"); });
        });
        return el("div", { className: "bonde-actions", style: "display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px" }, [
          el("span", { text: (row.name || "كاشير") + " · " + (row.phone || "") + (row.disabled ? " · مقفول" : "") }),
          toggle,
          reset
        ]);
      }))
      : el("span", { className: "bonde-field-hint", text: "مفيش حسابات كاشير لسه." });

    return el("div", {}, [
      el("label", { className: "bonde-field-label", text: "حسابات الكاشير" }),
      el("span", { className: "bonde-field-hint", text: "الكاشير بيدخل شاشة الكاشير بس: الطلبات، الطباعة، والمرتجع. مش بيشوف الأسعار للتعديل، ولا التصدير، ولا الإعدادات، ولا حسابك." }),
      el("div", { className: "bonde-form" }, [nameInput, phoneInput, passInput]),
      el("div", { className: "bonde-form-actions" }, [add]),
      list
    ]);
  }

  function settingsView() {
    var settings = (state.data && state.data.settings) || {};
    var phone = el("input", { className: "bonde-input", type: "tel", inputmode: "tel", value: settings.whatsapp || "", placeholder: "201098421598" });
    var savePhone = el("button", { type: "button", className: "bonde-btn is-primary is-small", text: "احفظ الرقم" });
    savePhone.addEventListener("click", function () {
      var digits = phone.value.replace(/[^0-9]/g, "");
      if (digits.length < 10) { setMessage("رقم الواتساب لازم يكون بالكود الدولي من غير +.", "error"); return; }
      saveSettings({ whatsapp: digits });
    });

    var callInput = el("input", { className: "bonde-input", type: "tel", inputmode: "tel", value: settings.phone || "", placeholder: "01108495488" });
    var saveCall = el("button", { type: "button", className: "bonde-btn is-small", text: "احفظ رقم الاتصال" });
    saveCall.addEventListener("click", function () {
      var digits = callInput.value.replace(/[^0-9]/g, "");
      if (digits && (digits.length < 8 || digits.length > 15)) { setMessage("رقم الاتصال مش صح.", "error"); return; }
      saveSettings({ phone: digits });
    });

    var hoursInput = el("input", { className: "bonde-input", type: "text", value: settings.hours || "", maxlength: "120", placeholder: "مثال: كل يوم من ١٢ الظهر لـ٢ بعد نص الليل" });
    var addressInput = el("input", { className: "bonde-input", type: "text", value: settings.address || "", maxlength: "120", placeholder: "مثال: ٥ شارع الهرم، الجيزة" });
    var mapsInput = el("input", { className: "bonde-input", type: "url", value: settings.maps_url || "", maxlength: "400", placeholder: "https://maps.app.goo.gl/..." });
    var saveRestaurant = el("button", { type: "button", className: "bonde-btn is-small", text: "احفظ بيانات المطعم" });
    saveRestaurant.addEventListener("click", function () {
      if (state.busy) return;
      state.busy = true;
      render();
      api("/api/admin/settings", {
        hours: hoursInput.value.trim(),
        address: addressInput.value.trim(),
        maps_url: mapsInput.value.trim()
      }).then(function (data) {
        state.busy = false;
        state.data.settings.hours = data.settings.hours;
        state.data.settings.address = data.settings.address;
        state.data.settings.maps_url = data.settings.maps_url;
        setMessage("بيانات المطعم اتحفظت.", "ok");
      }).catch(function (error) {
        state.busy = false;
        setMessage(error.message, "error");
      });
    });

    var rate = Number(settings.points_rate) || 0;
    var pointsInput = el("input", { className: "bonde-input is-num", type: "number", inputmode: "numeric", min: "0", max: "100", step: "1", value: String(rate) });
    var savePoints = el("button", { type: "button", className: "bonde-btn is-small", text: "احفظ النقاط" });
    savePoints.addEventListener("click", function () {
      var value = Number(pointsInput.value);
      if (!isFinite(value) || value < 0 || value > 100 || Math.round(value) !== value) {
        setMessage("اكتب رقم صحيح من ٠ لـ100.", "error");
        return;
      }
      saveSettings({ points_rate: value });
    });

    var current = el("input", { className: "bonde-input", type: "password", autocomplete: "current-password" });
    var next = el("input", { className: "bonde-input", type: "password", autocomplete: "new-password" });
    var confirm = el("input", { className: "bonde-input", type: "password", autocomplete: "new-password" });
    var change = el("button", { type: "button", className: "bonde-btn is-small", text: "غيّر كلمة السر" });
    change.addEventListener("click", function () {
      if (next.value.length < 8) { setMessage("كلمة السر الجديدة لازم 8 حروف على الأقل.", "error"); return; }
      if (next.value !== confirm.value) { setMessage("كلمتين السر مش زي بعض.", "error"); return; }
      api("/api/admin/password", { current: current.value, next: next.value })
        .then(function () { setMessage("كلمة السر اتغيرت.", "ok"); })
        .catch(function (error) { setMessage(error.message, "error"); });
    });

    return el("section", { className: "file-group" }, [
      el("h2", { className: "file-group-heading", text: "الإعدادات" }),
      el("div", { className: "bonde-form" }, [
        el("div", {}, [
          el("label", { className: "bonde-field-label", text: "رقم واتساب المطعم" }),
          phone,
          el("span", { className: "bonde-field-hint", text: "الطلبات بتوصل على الرقم ده. اكتبه بالكود الدولي من غير +، مثال 201098421598." }),
          el("div", { className: "bonde-form-actions" }, [savePhone])
        ]),
        el("div", {}, [
          el("label", { className: "bonde-field-label", text: "المطعم على الموقع" }),
          callInput,
          el("span", { className: "bonde-field-hint", text: "الرقم اللي بيظهر للعميل في أول التطبيق، وبيتصل منه بدوسة. لو سيبته فاضي بيظهر رقم الواتساب." }),
          el("div", { className: "bonde-form-actions" }, [saveCall]),
          hoursInput,
          addressInput,
          mapsInput,
          el("span", { className: "bonde-field-hint", text: "لو سبتهم فاضيين، كارت المطعم مش بيظهر في الصفحة الرئيسية." }),
          el("div", { className: "bonde-form-actions" }, [saveRestaurant])
        ]),
        el("div", {}, [
          el("label", { className: "bonde-field-label", text: "مناطق التوصيل ورسومها" }),
          areasEditor()
        ]),
        el("div", {}, [
          el("label", { className: "bonde-field-label", text: "النقاط" }),
          pointsInput,
          el("span", { className: "bonde-field-hint", text: "كام نقطة العميل ياخدها عن كل ١٠ جنيه في الطلب. دلوقتي " + rate + " نقطة." }),
          el("div", { className: "bonde-form-actions" }, [savePoints])
        ]),
        staffSection(),
        el("div", {}, [
          el("label", { className: "bonde-field-label", text: "تصدير البيانات" }),
          el("div", { className: "bonde-form-actions" }, [
            el("a", { className: "bonde-btn is-small", href: "/api/admin/export?kind=orders", text: "تصدير الطلبات CSV" }),
            el("a", { className: "bonde-btn is-small", href: "/api/admin/export?kind=refunds", text: "تصدير المرتجعات CSV" }),
            el("a", { className: "bonde-btn is-small", href: "/api/admin/export?kind=menu", text: "تصدير المنيو CSV" })
          ]),
          el("span", { className: "bonde-field-hint", text: "بتفتح في Excel بالعربي على طول." })
        ]),
        el("div", {}, [
          el("label", { className: "bonde-field-label", text: "تغيير كلمة السر" }),
          el("div", { className: "bonde-form" }, [current, next, confirm]),
          el("div", { className: "bonde-form-actions" }, [change])
        ]),
        messageNode()
      ])
    ]);
  }

  function loadErrors() {
    if (state.errorsBusy) return;
    state.errorsBusy = true;
    api("/api/admin/errors")
      .then(function (data) {
        state.errorsBusy = false;
        state.errors = data || { errors: [], count24: 0, count7d: 0 };
        render();
      })
      .catch(function (error) {
        state.errorsBusy = false;
        state.errors = state.errors || { errors: [], count24: 0, count7d: 0 };
        setMessage(error.message, "error");
      });
  }

  function errorsView() {
    if (!state.errors && !state.errorsBusy) loadErrors();
    var data = state.errors || { errors: [], count24: 0, count7d: 0 };
    var rows = data.errors || [];

    var head = el("div", { className: "bonde-stats" }, [
      el("div", { className: "bonde-stat" }, [
        el("span", { className: "bonde-stat-label", text: "آخر ٢٤ ساعة" }),
        el("strong", { className: "bonde-stat-value", text: String(data.count24 || 0) })
      ]),
      el("div", { className: "bonde-stat" }, [
        el("span", { className: "bonde-stat-label", text: "آخر ٧ أيام" }),
        el("strong", { className: "bonde-stat-value", text: String(data.count7d || 0) })
      ])
    ]);

    var list = rows.length
      ? el("div", { className: "bonde-errors" }, rows.map(function (row) {
        var when = "";
        try {
          when = new Date(row.at).toLocaleString("ar-EG", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
        } catch (error) { when = ""; }
        return el("div", { className: "bonde-error-row" }, [
          el("div", { className: "bonde-error-head" }, [
            el("strong", { text: row.path || "—" }),
            el("span", { className: "bonde-error-when", text: when })
          ]),
          el("p", { className: "bonde-error-msg", text: row.message || "" }),
          el("p", { className: "bonde-error-meta", text: (row.method || "") + " · " + (row.ip || "") })
        ]);
      }))
      : el("p", { className: "bonde-field-hint", text: "مفيش أخطاء متسجلة. ده خبر حلو." });

    return el("section", { className: "file-group" }, [
      el("h2", { className: "file-group-heading", text: "الأخطاء" }),
      el("p", { className: "file-p", text: "أي مشكلة غير متوقعة بتحصل على السيرفر بتتسجل هنا، والعميل بيشوف رسالة عامة. لو الرقم فوق زاد، يبقى في حاجة محتاجة نظرة." }),
      head,
      list,
      el("p", { className: "bonde-field-hint", text: "بيتسجل المسار والوقت ونص الخطأ. الأخطاء الأقدم من ٣٠ يوم بتتنضف لوحدها." })
    ]);
  }

  function dashboardView() {
    var body = state.data
      ? (state.view === "menu" ? menuView() : state.view === "offers" ? offersView() : state.view === "orders" ? ordersView() : state.view === "complaints" ? complaintsView() : state.view === "errors" ? errorsView() : settingsView())
      : el("p", { className: "bonde-loading", text: "بنجيب المنيو..." });

    return el("main", { className: "file-card", dir: "rtl", lang: "ar", "data-width": "fluid" }, [
      el("div", { className: "bonde-topbar" }, [
        el("div", { className: "bonde-topbar-title" }, [
          el("strong", { text: "لوحة المطعم" }),
          el("span", { text: (state.user && state.user.name ? state.user.name : "") + " · بونتي" })
        ]),
        logo("small")
      ]),
      state.view === "orders" || state.view === "errors" ? null : statsSection(),
      state.view === "orders" || state.view === "errors" ? null : statusSection(),
      messageNode(),
      tabs(),
      body,
      el("div", { className: "bonde-actions" }, [
        (function () {
          var logout = el("button", { type: "button", className: "bonde-btn is-small", text: "خروج" });
          logout.addEventListener("click", function () {
            api("/api/auth/logout", {}).then(function () {
              state.user = null;
              state.data = null;
              state.msg = null;
              render();
            }).catch(function () {
              state.user = null;
              state.data = null;
              render();
            });
          });
          return logout;
        })(),
        state.user && state.user.role === "admin"
          ? el("a", { className: "bonde-btn is-small", href: "/control", text: "صفحة التحكم" })
          : null,
        el("a", { className: "bonde-btn is-small", href: "/", text: "افتح الموقع" })
      ]),
      el("footer", { className: "file-closing", text: "أي تعديل هنا بيظهر في الموقع على طول، من غير ما ننشر حاجة." })
    ]);
  }

  function render() {
    var root = document.getElementById("root");
    if (!root) return;
    root.innerHTML = "";
    root.appendChild(state.user ? dashboardView() : loginView());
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
          state.user = data;
          loadDashboard();
          pollOrders();
          setInterval(pollOrders, 30000);
        } else {
          state.user = null;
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
