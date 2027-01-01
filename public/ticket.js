(function () {
  var root = document.getElementById("root");
  var id = new URLSearchParams(location.search).get("id") || "";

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

  function money(value) { return value + " ج.م"; }

  function when(value) {
    try {
      var date = new Date(value);
      return date.toLocaleDateString("ar-EG", { day: "numeric", month: "long" }) + " · " +
        date.toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" });
    } catch (error) { return value; }
  }

  var TYPE = { delivery: "توصيل", pickup: "استلام", dinein: "في المطعم" };

  if (!id) {
    root.innerHTML = "";
    root.appendChild(el("p", { className: "file-p", text: "رقم الطلب ناقص." }));
    return;
  }

  fetch("/api/admin/ticket?id=" + encodeURIComponent(id), { credentials: "same-origin", headers: { accept: "application/json" } })
    .then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (data) {
        if (!response.ok) throw new Error(data.error || "مقدرناش نجيب الطلب.");
        return data.order;
      });
    })
    .then(function (order) {
      var lines = (order.items || []).map(function (line) {
        return el("div", { className: "bonde-ticket-line" }, [
          el("span", { className: "bonde-ticket-qty", text: line.qty + "×" }),
          el("span", { className: "bonde-ticket-name", text: line.name }),
          el("span", { className: "bonde-ticket-price", text: money(line.qty * line.price) })
        ]);
      });

      var print = el("button", { type: "button", className: "bonde-btn is-primary", text: "اطبع التذكرة" });
      print.addEventListener("click", function () { window.print(); });

      root.innerHTML = "";
      root.appendChild(el("div", { className: "bonde-ticket" }, [
        el("div", { className: "bonde-ticket-head" }, [
          el("strong", { text: "بونتي" }),
          el("span", { text: "طلب رقم " + order.code })
        ]),
        el("div", { className: "bonde-ticket-meta" }, [
          el("div", { text: when(order.created_at) }),
          el("div", { text: "نوع الطلب: " + (TYPE[order.fulfillment] || TYPE.delivery) }),
          order.area ? el("div", { text: "المنطقة: " + order.area }) : null,
          el("div", { text: "الدفع: كاش عند التسليم" }),
          order.customer_name ? el("div", { text: "الاسم: " + order.customer_name }) : null,
          order.customer_phone ? el("div", { text: "الموبايل: " + order.customer_phone }) : null,
          order.address ? el("div", { text: "العنوان: " + order.address }) : null
        ]),
        el("div", { className: "bonde-ticket-lines" }, lines),
        order.delivery_fee ? el("div", { className: "bonde-ticket-total" }, [
          el("span", { text: "التوصيل" }),
          el("span", { text: money(order.delivery_fee) })
        ]) : null,
        el("div", { className: "bonde-ticket-total" }, [
          el("span", { text: "الإجمالي" }),
          el("span", { text: money(order.total) })
        ]),
        order.note ? el("div", { className: "bonde-ticket-note", text: "ملاحظة: " + order.note }) : null,
        el("div", { className: "bonde-actions bonde-ticket-actions" }, [print])
      ]));
    })
    .catch(function (error) {
      root.innerHTML = "";
      root.appendChild(el("p", { className: "file-p", text: error.message }));
    });
})();
