/* صفحة التحكم: حساب المالك بس. بتفتح وتقفل استقبال الطلبات،
   بتقفل حساب صاحب المطعم، وبتعمل له كلمة سر جديدة. */
(function () {
  "use strict";

  var root = document.getElementById("root");
  var state = { data: null, msg: null, msgKind: "", busy: false };

  function el(tag, props, children) {
    var node = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach(function (key) {
        var value = props[key];
        if (value === null || value === undefined || value === false) return;
        if (key === "className") node.className = value;
        else if (key === "text") node.textContent = value;
        else node.setAttribute(key, value === true ? "" : value);
      });
    }
    (children || []).forEach(function (child) {
      if (!child) return;
      node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
    });
    return node;
  }

  // باسورد سهل يتكتب على الموبايل: حروف وأرقام بس، من غير رموز
  // ومن غير الحروف اللي بتتلخبط (0 O 1 l I).
  function makePassword(length) {
    var letters = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
    var digits = "23456789";
    var all = letters + digits;
    var out = "";
    var bytes = new Uint32Array(length);
    crypto.getRandomValues(bytes);
    for (var i = 0; i < length; i += 1) out += all[bytes[i] % all.length];
    if (!/[0-9]/.test(out)) {
      out = out.slice(0, length - 1) + digits[bytes[0] % digits.length];
    }
    return out;
  }

  function api(body) {
    return fetch("/api/admin/control", {
      method: body ? "POST" : "GET",
      credentials: "same-origin",
      headers: body
        ? { "content-type": "application/json", "x-bonde": "1", accept: "application/json" }
        : { accept: "application/json" },
      body: body ? JSON.stringify(body) : undefined
    }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (data) {
        if (!response.ok) throw new Error(data.error || "حصلت مشكلة، جرب تاني.");
        return data;
      });
    });
  }

  function setMessage(text, kind) {
    state.msg = text;
    state.msgKind = kind || "ok";
    render();
  }

  function reload() {
    api(null).then(function (data) {
      state.data = data;
      render();
    }).catch(function (error) {
      state.data = null;
      state.msg = error.message;
      state.msgKind = "error";
      render();
    });
  }

  function messageNode() {
    if (!state.msg) return null;
    return el("p", { className: "bonde-field-hint", "data-tone": state.msgKind, text: state.msg });
  }

  function render() {
    root.textContent = "";
    if (!state.data) {
      root.appendChild(el("p", { className: "bonde-field-hint", "data-tone": "error", text: state.msg || "بنجهز الصفحة..." }));
      if (!state.msg) reload();
      return;
    }
    var data = state.data;
    var owner = data.owner || {};

    var ordersBtn = el("button", {
      type: "button",
      className: "bonde-btn " + (data.orders_enabled ? "is-danger" : "is-primary"),
      text: data.orders_enabled ? "اقفل استقبال الطلبات" : "افتح استقبال الطلبات"
    });
    ordersBtn.addEventListener("click", function () {
      if (state.busy) return;
      state.busy = true;
      api({ action: "orders", closed: !!data.orders_enabled }).then(function () {
        state.busy = false;
        setMessage(data.orders_enabled ? "استقبال الطلبات اتقفل." : "استقبال الطلبات اتفتح.", "ok");
        reload();
      }).catch(function (error) {
        state.busy = false;
        setMessage(error.message, "error");
      });
    });

    var ownerBtn = el("button", {
      type: "button",
      className: "bonde-btn " + (owner.disabled ? "is-primary" : "is-danger"),
      text: owner.disabled ? "افتح حساب صاحب المطعم" : "اقفل حساب صاحب المطعم"
    });
    ownerBtn.addEventListener("click", function () {
      if (state.busy) return;
      state.busy = true;
      api({ action: "toggle-owner", disabled: !owner.disabled }).then(function () {
        state.busy = false;
        setMessage(owner.disabled ? "حساب صاحب المطعم اتفتح." : "حساب صاحب المطعم اتقفل.", "ok");
        reload();
      }).catch(function (error) {
        state.busy = false;
        setMessage(error.message, "error");
      });
    });

    var pass = el("input", { className: "bonde-input", type: "password", id: "control-new-password", autocomplete: "new-password", placeholder: "كلمة السر الجديدة" });
    var generate = el("button", { type: "button", className: "bonde-btn is-small", text: "ولّد باسورد سهل الكتابة" });
    generate.addEventListener("click", function () {
      pass.type = "text";
      pass.value = makePassword(14);
      setMessage("الباسورد الجديد ظاهر فوق — ابعته لصاحب المطعم في رسالة خاصة، وبعدها اضغط «احفظ كلمة السر».", "ok");
    });
    var savePass = el("button", { type: "button", className: "bonde-btn is-primary", text: "احفظ كلمة السر" });
    savePass.addEventListener("click", function () {
      if (state.busy) return;
      var value = pass.value;
      if (value.length < 8) { setMessage("كلمة السر الجديدة لازم 8 حروف على الأقل.", "error"); return; }
      state.busy = true;
      api({ action: "password", password: value }).then(function () {
        state.busy = false;
        pass.value = "";
        setMessage("كلمة السر اتغيرت، وكل جلسات صاحب المطعم القديمة اتقفلت.", "ok");
        reload();
      }).catch(function (error) {
        state.busy = false;
        setMessage(error.message, "error");
      });
    });

    var totpBtn = el("button", {
      type: "button", className: "bonde-btn is-small",
      text: owner.totp ? "اقفل التحقق بخطوتين" : "التحقق بخطوتين مش شغال"
    });
    if (!owner.totp) totpBtn.disabled = true;
    totpBtn.addEventListener("click", function () {
      if (state.busy || !owner.totp) return;
      if (!confirm("متأكد؟ هيتقفل التحقق بخطوتين على حساب صاحب المطعم، والدخول هيرجع بكلمة السر بس.")) return;
      state.busy = true;
      api({ action: "totp-off" }).then(function () {
        state.busy = false;
        setMessage("التحقق بخطوتين اتقفل على حساب صاحب المطعم.", "ok");
        reload();
      }).catch(function (error) {
        state.busy = false;
        setMessage(error.message, "error");
      });
    });

    root.appendChild(el("section", { className: "file-group" }, [
      el("h2", { className: "file-group-heading", text: "صاحب المطعم" }),
      el("p", { className: "bonde-field-hint", text: (owner.name || "صاحب المطعم") + " · " + (owner.phone || "من غير رقم") }),
      el("p", { className: "bonde-field-hint", text: owner.disabled ? "الحساب مقفول دلوقتي: مش هيقدر يدخل." : "الحساب مفتوح وبيقدر يدخل." }),
      el("p", { className: "bonde-field-hint", text: owner.totp
        ? "التحقق بخطوتين شغال: الدخول محتاج كود من تطبيق Authenticator. لو موبايله ضاع، اقفله من هنا."
        : "التحقق بخطوتين مقفول." }),
      el("div", { className: "bonde-form-actions" }, [ownerBtn, totpBtn])
    ]));

    root.appendChild(el("section", { className: "file-group" }, [
      el("h2", { className: "file-group-heading", text: "استقبال الطلبات" }),
      el("p", { className: "bonde-field-hint", text: data.orders_enabled ? "الطلبات مفتوحة للعملاء دلوقتي." : "الطلبات مقفولة دلوقتي: العميل مش هيقدر يطلب." }),
      el("div", { className: "bonde-form-actions" }, [ordersBtn])
    ]));

    root.appendChild(el("section", { className: "file-group" }, [
      el("h2", { className: "file-group-heading", text: "كلمة سر جديدة لصاحب المطعم" }),
      el("div", { className: "bonde-form" }, [pass]),
      el("div", { className: "bonde-form-actions" }, [generate, savePass]),
      el("p", { className: "bonde-field-hint", text: "بعد الحفظ، جلساته القديمة كلها بتتقفل وهو بيدخل بالجديدة. ابعتهاله في رسالة خاصة مش هنا." }),
      el("p", { className: "bonde-field-hint", text: "زرار التوليد بيعمل باسورد ١٤ حرف/رقم من غير رموز، عشان يتكتب على الموبايل بسهولة." })
    ]));

    var msg = messageNode();
    if (msg) root.appendChild(msg);
  }

  reload();
})();
