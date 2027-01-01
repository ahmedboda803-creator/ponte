/* تبديل لغة الواجهة: عربي (الافتراضي) أو إنجليزي.
   أسماء الأصناف والأقسام بتيجي من الداتابيز بالعربي، وبتفضل زي ما هي. */
(function () {
  "use strict";

  var EN = {
    "بيتزا · كريب · ساندوتش · بروست": "Pizza · Crepe · Sandwich · Broast",
    "اختار من المنيو، والسلة بتحسب الإجمالي لوحدها، وأول ما تأكد الطلب بيتجهز جاهز للإرسال على واتساب المطعم.":
      "Pick from the menu, the cart totals itself, and your order is ready to send on the restaurant's WhatsApp.",
    "المنيو": "Menu",
    "طلبك": "Your order",
    "نسخة تحت التجهيز": "Preview version",
    "الأصناف والأسعار اللي تحت تجريبية، فزرار التأكيد مقفول لحد ما المنيو الحقيقي يتسجل.":
      "The items and prices below are samples, so the confirm button stays locked until the real menu is saved.",
    "صورة توضيحية للأكل، مش صورة من المطعم.": "Stock photo, not a photo from the restaurant.",
    "أضف": "Add",
    "قلل": "Decrease",
    "زود": "Increase",
    "دوّر على صنف…": "Search the menu…",
    "مفيش صنف بالاسم ده. جرب كلمة تانية.": "No item matches that. Try another word.",
    "السلة فاضية. اختار صنف من المنيو فوق، وهتلاقي طلبك هنا.":
      "Your cart is empty. Pick an item from the menu above and it shows up here.",
    "الإجمالي": "Total",
    "للواحد": "each",
    "ملاحظة للمطعم (اختياري)": "Note for the restaurant (optional)",
    "مثال: من غير بصل، والطلب سفري": "e.g. no onions, takeaway",
    "أي تفاصيل تحب صاحب المطعم يعرفها قبل ما يجهز الطلب.": "Anything the restaurant should know before preparing your order.",
    "الرسالة اللي هتتبعت": "Message preview",
    "انسخ نص الطلب": "Copy order text",
    "اتنسخ": "Copied",
    "نوع الطلب": "Order type",
    "توصيل": "Delivery",
    "استلام": "Pickup",
    "في المطعم": "Dine in",
    "اسمك ورقمك (اختياري)": "Your name and number (optional)",
    "اسمك": "Your name",
    "لو كتبتهم، المطعم يعرف يكلمك، والطلب يبان في اللوحة باسمك.":
      "If you add them, the restaurant can call you and the order shows under your name.",
    "عنوان التوصيل": "Delivery address",
    "اسم الشارع ورقم العمارة والدور": "Street, building number, floor",
    "اكتب العنوان بالتفصيل عشان الطلب يوصلك بسرعة.": "Write the full address so the order reaches you quickly.",
    "تأكيد الطلب": "Confirm order",
    "زرار التأكيد هيفتح أول ما المنيو الحقيقي والأسعار يتسجلوا.": "The confirm button opens once the real menu and prices are saved.",
    "اختار صنف الأول عشان يتجهز الطلب.": "Pick an item first.",
    "هيفتح واتساب ومعاه الطلب مكتوب، وانت اللي بتبعت الرسالة.": "WhatsApp opens with your order written out; you send the message.",
    "طلبك بيتحفظ في حسابك كمان، وتلاقيه في \"طلباتي\".": "Your order is also saved to your account, under Orders.",
    "لو عايز طلبك يتحفظ في حسابك، ": "To keep your order in your account, ",
    "اعمل حساب أو سجل الدخول": "create an account or sign in",
    "الطلب بيتجهز هنا وبيتبعت على واتساب بونتي. مفيش دفع أونلاين.":
      "Your order is prepared here and sent on PONTE's WhatsApp. No online payment.",
    "طلباتي وحسابي": "My orders and account",
    "ثبّت بونتي على شاشتك واطلب أسرع.": "Install PONTE on your home screen to order faster.",
    "ثبّت": "Install",
    "إخفاء": "Dismiss",
    "بيتحفظ الطلب...": "Saving…",
    "اتجاهات على الخريطة": "Directions on the map",
    "مواعيد العمل": "Opening hours",
    "العنوان": "Address",
    "انسخ نص الطلب": "Copy order text",

    /* حساب */
    "حسابي": "My account",
    "بونتي · طلباتك محفوظة": "PONTE · your orders are saved",
    "سجل حسابك عشان نحفظ اسمك ورقمك وعنوانك، وتلاقي طلباتك اللي فاتت في أي وقت.":
      "Create an account so we keep your name, number and address, and you can find your past orders any time.",
    "تسجيل الدخول": "Sign in",
    "حساب جديد": "New account",
    "الموبايل": "Mobile number",
    "كلمة السر": "Password",
    "دخول": "Sign in",
    "اعمل حساب": "Create account",
    "معنديش حساب — اعمل حساب جديد": "No account — create one",
    "عندي حساب — سجل الدخول": "I have an account — sign in",
    "8 حروف على الأقل.": "At least 8 characters.",
    "بنستخدمه عشان نعرف طلباتك.": "We use it to find your orders.",
    "التحقق بخطوتين": "Two-step verification",
    "كود التحقق": "Verification code",
    "التحقق بخطوتين شغال على الحساب ده.": "Two-step verification is on for this account.",
    "شغّل التحقق بخطوتين": "Turn on two-step verification",
    "تأكيد الكود": "Confirm code",
    "تأكيد وتشغيل": "Confirm and turn on",
    "أوقفه": "Turn it off",
    "أكواد استرجاع جديدة": "New recovery codes",
    "احفظ الأكواد دي في مكان آمن. كل كود بيشتغل مرة واحدة، وبيهمك لو الموبايل ضاع.":
      "Save these codes somewhere safe. Each works once, and they matter if you lose your phone.",
    "خلصت، خبّيتهم": "Done, saved them",
    "١. افتح تطبيق Authenticator على موبايلك واعمل «إضافة حساب» يدوي.":
      "1. Open your authenticator app and add an account manually.",
    "٢. اكتب الكود ده:": "2. Enter this code:",
    "٣. اكتب الست أرقام اللي بتظهر في التطبيق عشان نتأكد إنه شغال.":
      "3. Enter the 6 digits the app shows so we know it works.",
    "أو دوس هنا لو التطبيق على نفس الموبايل": "Or tap here if the app is on this phone",
    "حماية زيادة لحسابك: بعد كلمة السر، التطبيق بيطلب كود ٦ أرقام من موبايلك. مجاني، وبدون رسايل SMS.":
      "Extra protection: after your password we ask for a 6-digit code from your phone. Free, no SMS.",
    "التحقق بخطوتين شغال على حسابك. الدخول بيطلب كلمة السر + كود من تطبيق Authenticator.":
      "Two-step verification is on. Signing in asks for your password plus a code from your authenticator app.",
    "لو عايز نحفظه لطلباتك الجاية.": "Optional, saved for your next orders.",
    "رجوع للمنيو": "Back to the menu",
    "بياناتي": "My details",
    "احفظ بياناتي": "Save my details",
    "خروج": "Sign out",
    "طلباتي": "My orders",
    "مفيش طلبات محفوظة لسه. أول طلب تأكده من الموقع بيتحفظ هنا.":
      "No saved orders yet. The first order you confirm from the site lands here.",
    "بنجيب طلباتك...": "Loading your orders…",
    "المفضلة": "Favorites",
    "شيل": "Remove",
    "نقاطي": "My points",
    "رصيدك": "Balance",
    "شكوى أو ملاحظة": "Complaint or note",
    "وصلتنا شكوتك، والمطعم هيراجعها.": "We received your complaint; the restaurant will review it.",
    "لو حاجة مش عاجبتك في الطلب أو الخدمة، اكتبها هنا والمطعم يشوفها.":
      "If something about your order or service is wrong, write it here and the restaurant sees it.",
    "رقمك": "Your number",
    "رقم الطلب": "Order number",
    "لو عندك رقم الطلب اكتبه، أو سيبه فاضي.": "Add it if you have it, or leave it blank.",
    "شكوتك": "Your complaint",
    "اكتب شكوتك أو ملاحظاتك": "Write your complaint or note",
    "ابعت": "Send",
    "اطلب تاني": "Order again",
    "لسه ما اتأكدش": "Not confirmed yet",
    "الطلب ده محفوظ بس المطعم لسه ما استلمش رسالة الواتساب. ابعت الرسالة اللي فتحتلك والمطعم هيأكده.":
      "This order is saved but the restaurant has not received the WhatsApp message yet. Send the message that opened and the restaurant will confirm it.",
    "جديد": "New",
    "بيتجهز": "Preparing",
    "جاهز": "Ready",
    "في الطريق": "On the way",
    "تم": "Done",
    "مفيش أصناف في المفضلة. اضغط القلب جنب أي صنف في ": "No favorites yet. Tap the heart next to any item in ",
    "وهتلاقيه هنا.": "and it shows up here.",
    "مش متاح دلوقتي": "Not available right now"
  };

  var lang = "ar";
  try { lang = localStorage.getItem("bonde.lang") === "en" ? "en" : "ar"; } catch (error) { lang = "ar"; }

  function apply(next) {
    lang = next === "en" ? "en" : "ar";
    try { localStorage.setItem("bonde.lang", lang); } catch (error) { /* ignore */ }
    document.documentElement.lang = lang === "en" ? "en" : "ar";
    document.documentElement.dir = lang === "en" ? "ltr" : "rtl";
  }

  window.BONDE_I18N = {
    lang: function () { return lang; },
    isEnglish: function () { return lang === "en"; },
    set: apply,
    toggle: function () { apply(lang === "en" ? "ar" : "en"); },
    t: function (text) {
      if (lang !== "en") return text;
      return Object.prototype.hasOwnProperty.call(EN, text) ? EN[text] : text;
    }
  };

  apply(lang);
})();
