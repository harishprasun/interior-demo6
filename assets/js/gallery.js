/* Filter chips + accessible lightbox (no third-party libraries) */
(function () {
  "use strict";
  var d = document;
  d.querySelectorAll(".chips[role=group]").forEach(function (group) {
    var grid = group.parentElement.querySelector("[data-gallery]");
    group.addEventListener("click", function (e) {
      var b = e.target.closest("[data-filter]"); if (!b || !grid) return;
      group.querySelectorAll("[data-filter]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
      var f = b.getAttribute("data-filter");
      grid.querySelectorAll(".pcard").forEach(function (c) { c.hidden = !(f === "all" || c.getAttribute("data-cat") === f); });
    });
  });
  var lb = d.querySelector("[data-lb]"); if (!lb) return;
  var img = lb.querySelector("[data-lb-img]"), cap = lb.querySelector("[data-lb-cap]"), list = [], idx = 0, opener;
  function show(i) {
    idx = (i + list.length) % list.length; var b = list[idx];
    img.src = b.getAttribute("data-full"); img.alt = b.getAttribute("data-cap") || ""; cap.textContent = b.getAttribute("data-cap") || "";
  }
  function open(btn) {
    if (document.documentElement.classList.contains("is-editing")) return;
    var grid = btn.closest("[data-gallery]");
    list = Array.prototype.slice.call(grid.querySelectorAll("[data-lb-open]")).filter(function (b) { return !b.closest("[hidden]"); });
    opener = btn; lb.hidden = false; d.body.classList.add("no-scroll"); show(list.indexOf(btn));
    lb.querySelector("[data-lb-close]").focus();
  }
  function close() { lb.hidden = true; d.body.classList.remove("no-scroll"); img.removeAttribute("src"); if (opener) opener.focus(); }
  d.addEventListener("click", function (e) { var b = e.target.closest("[data-lb-open]"); if (b) { e.preventDefault(); open(b); } });
  lb.querySelector("[data-lb-close]").addEventListener("click", close);
  lb.querySelector("[data-lb-prev]").addEventListener("click", function () { show(idx - 1); });
  lb.querySelector("[data-lb-next]").addEventListener("click", function () { show(idx + 1); });
  lb.addEventListener("click", function (e) { if (e.target === lb || e.target.classList.contains("lb__fig")) close(); });
  lb.addEventListener("keydown", function (e) {
    if (e.key === "Escape") close();
    if (e.key === "ArrowRight") show(idx + 1);
    if (e.key === "ArrowLeft") show(idx - 1);
    if (e.key === "Tab") { var f = lb.querySelectorAll("button"); if (e.shiftKey && d.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && d.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); } }
  });
  var sx = 0;
  lb.addEventListener("touchstart", function (e) { sx = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener("touchend", function (e) { var dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) show(idx + (dx < 0 ? 1 : -1)); });
})();
