/* PONTE: swipe sideways to move between menu categories.
   Additive only - taps, vertical scrolling and everything else behave as before. */
(function () {
  var COMMIT_PX = 44;   // drag further than this to change category
  var LOCK_PX = 8;      // movement before deciding which way the gesture goes
  var SLOP_PX = 6;      // movement that counts as a drag rather than a tap
  var gesture = null;

  function tabs() {
    return Array.prototype.slice.call(document.querySelectorAll(".bonde-tab"));
  }
  function activeIndex() {
    var list = tabs();
    for (var i = 0; i < list.length; i++) {
      if (list[i].getAttribute("aria-pressed") === "true") return i;
    }
    return 0;
  }
  function heroEl() {
    return document.querySelector(".bonde-hero");
  }
  function menuBox() {
    var root = document.querySelector(".bonde-tabs");
    return root ? (root.parentElement || root) : null;
  }
  function inMenu(target) {
    var box = menuBox();
    return !!(box && target && target.nodeType === 1 && box.contains(target));
  }

  var style = document.createElement("style");
  style.textContent =
    ".bonde-tabs,.bonde-hero,.bonde-items{touch-action:pan-y pinch-zoom}" +
    ".bonde-hero img{-webkit-user-drag:none}";
  (document.head || document.documentElement).appendChild(style);

  function settle(el) {
    if (!el) return;
    el.style.transition = "transform 200ms cubic-bezier(.22,.61,.36,1)";
    el.style.transform = "";
  }

  function suppressNextClick() {
    var kill = function (event) {
      event.stopPropagation();
      event.preventDefault();
      document.removeEventListener("click", kill, true);
    };
    document.addEventListener("click", kill, true);
    setTimeout(function () {
      document.removeEventListener("click", kill, true);
    }, 400);
  }

  document.addEventListener("pointerdown", function (event) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (!inMenu(event.target)) return;
    gesture = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      dx: 0,
      axis: null,
      hero: heroEl(),
      moved: false
    };
  }, true);

  document.addEventListener("pointermove", function (event) {
    if (!gesture || event.pointerId !== gesture.id) return;
    var dx = event.clientX - gesture.x;
    var dy = event.clientY - gesture.y;
    if (gesture.axis === null) {
      if (Math.abs(dx) < LOCK_PX && Math.abs(dy) < LOCK_PX) return;
      gesture.axis = Math.abs(dx) > Math.abs(dy) * 1.2 ? "x" : "y";
      if (gesture.axis === "y") {
        gesture = null;   // vertical gesture: leave it to the page
        return;
      }
    }
    if (gesture.axis !== "x") return;
    gesture.dx = dx;
    gesture.moved = true;
    if (gesture.hero) {
      gesture.hero.style.transition = "none";
      gesture.hero.style.transform = "translate3d(" + dx + "px,0,0)";
    }
  }, { capture: true, passive: true });

  function finish(event) {
    if (!gesture || event.pointerId !== gesture.id) return;
    var dx = gesture.dx;
    var hero = gesture.hero;
    var dragged = gesture.moved && Math.abs(dx) > SLOP_PX;
    gesture = null;
    settle(hero);
    if (!dragged) return;
    var list = tabs();
    var current = activeIndex();
    var next = current;
    if (Math.abs(dx) >= COMMIT_PX && list.length) {
      // The photo follows the finger: dragging it right brings the next category in
      // from the left, which is the order the Arabic tabs are read in.
      next = dx > 0 ? current + 1 : current - 1;
      if (next >= 0 && next < list.length) list[next].click();
    }
    // After our own click, so the gesture's trailing click cannot land on the zoom
    // button or a chip we just moved away from.
    suppressNextClick();
  }

  document.addEventListener("pointerup", finish, true);
  document.addEventListener("pointercancel", function (event) {
    if (!gesture || event.pointerId !== gesture.id) return;
    settle(gesture.hero);
    gesture = null;
  }, true);
})();
