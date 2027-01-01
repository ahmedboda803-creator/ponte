(function () {
  var deferred = null;
  var button = document.getElementById("install-btn");
  var hint = document.getElementById("install-hint");

  window.addEventListener("beforeinstallprompt", function (event) {
    event.preventDefault();
    deferred = event;
    button.hidden = false;
    hint.textContent = "اضغط الزرار وهنضيف بونتي على شاشتك.";
  });

  window.addEventListener("appinstalled", function () {
    button.hidden = true;
    hint.textContent = "اتثبت. افتح بونتي من الأيقونة على شاشتك.";
  });

  button.addEventListener("click", function () {
    if (!deferred) return;
    deferred.prompt();
    deferred.userChoice.then(function () {
      deferred = null;
      button.hidden = true;
    }).catch(function () {});
  });

  if (window.matchMedia("(display-mode: standalone)").matches) {
    button.hidden = true;
    hint.textContent = "التطبيق متثبت عندك بالفعل.";
  }

  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("/sw.js").catch(function () {});
    });
  }
})();
