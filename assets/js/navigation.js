/* Sticky header, desktop mega menus, mobile drawer with accordions */
(function () {
  "use strict";
  var d = document, hdr = d.querySelector("[data-hdr]");
  if (!hdr) return;
  var onScroll = function () { hdr.classList.toggle("is-solid", window.scrollY > 40); };
  window.addEventListener("scroll", onScroll, { passive: true }); onScroll();

  /* ---------- desktop mega + dropdown ---------- */
  var btns = Array.prototype.slice.call(d.querySelectorAll("[data-mega-btn],[data-drop-btn]"));
  function panel(b) { return d.getElementById(b.getAttribute("aria-controls")); }
  function closeAll(except) {
    btns.forEach(function (b) { if (b !== except) { b.setAttribute("aria-expanded", "false"); var p = panel(b); if (p) p.classList.remove("is-open"); } });
  }
  function open(b, focusFirst) {
    closeAll(b); b.setAttribute("aria-expanded", "true"); var p = panel(b); p.classList.add("is-open");
    if (focusFirst) { var a = p.querySelector("a"); if (a) a.focus(); }
  }
  var hoverTimer;
  btns.forEach(function (b) {
    var li = b.parentElement, p = panel(b);
    b.addEventListener("click", function () { b.getAttribute("aria-expanded") === "true" ? closeAll() : open(b); });
    b.addEventListener("keydown", function (e) { if (e.key === "ArrowDown") { e.preventDefault(); open(b, true); } });
    if (matchMedia("(hover:hover)").matches) {
      li.addEventListener("mouseenter", function () { clearTimeout(hoverTimer); hoverTimer = setTimeout(function () { open(b); }, 120); });
      li.addEventListener("mouseleave", function () { clearTimeout(hoverTimer); hoverTimer = setTimeout(function () { b.setAttribute("aria-expanded", "false"); p.classList.remove("is-open"); }, 220); });
    }
    p.addEventListener("keydown", function (e) {
      var links = Array.prototype.slice.call(p.querySelectorAll("a")).filter(function (a) { return a.offsetParent; });
      var i = links.indexOf(d.activeElement);
      if (e.key === "ArrowDown" || e.key === "ArrowRight") { e.preventDefault(); links[(i + 1) % links.length].focus(); }
      if (e.key === "ArrowUp" || e.key === "ArrowLeft") { e.preventDefault(); links[(i - 1 + links.length) % links.length].focus(); }
      if (e.key === "Home") { e.preventDefault(); links[0].focus(); }
      if (e.key === "End") { e.preventDefault(); links[links.length - 1].focus(); }
    });
    p.addEventListener("focusout", function (e) { if (!li.contains(e.relatedTarget)) { b.setAttribute("aria-expanded", "false"); p.classList.remove("is-open"); } });
  });
  d.addEventListener("click", function (e) { if (!e.target.closest(".nav")) closeAll(); });
  d.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    var openBtn = btns.filter(function (b) { return b.getAttribute("aria-expanded") === "true"; })[0];
    closeAll(); if (openBtn) openBtn.focus();
  });

  /* ---------- mobile drawer ---------- */
  var drawer = d.querySelector("[data-drawer]"), burger = d.querySelector("[data-burger]"), scrollY = 0, lastFocus;
  if (!drawer || !burger) return;
  function lock() { scrollY = window.scrollY; d.body.style.position = "fixed"; d.body.style.top = -scrollY + "px"; d.body.style.left = "0"; d.body.style.right = "0"; d.body.classList.add("no-scroll"); }
  function unlock() { d.body.classList.remove("no-scroll"); d.body.style.position = ""; d.body.style.top = ""; d.body.style.left = ""; d.body.style.right = ""; window.scrollTo(0, scrollY); }
  function openDrawer() {
    lastFocus = d.activeElement; drawer.hidden = false; lock();
    requestAnimationFrame(function () { drawer.classList.add("is-open"); });
    burger.setAttribute("aria-expanded", "true");
    setTimeout(function () { var c = drawer.querySelector("[data-drawer-close]"); if (c) c.focus(); }, 50);
  }
  function closeDrawer() {
    if (drawer.hidden) return;
    drawer.classList.remove("is-open"); burger.setAttribute("aria-expanded", "false"); unlock();
    setTimeout(function () { drawer.hidden = true; }, 380);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  burger.addEventListener("click", openDrawer);
  drawer.querySelector("[data-drawer-close]").addEventListener("click", closeDrawer);
  drawer.addEventListener("click", function (e) {
    if (e.target === drawer) closeDrawer();
    var a = e.target.closest("a"); if (a && drawer.contains(a)) closeDrawer();
  });
  drawer.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { closeDrawer(); return; }
    if (e.key !== "Tab") return;
    var f = Array.prototype.slice.call(drawer.querySelectorAll("a[href],button")).filter(function (x) { return x.offsetParent; });
    if (!f.length) return;
    if (e.shiftKey && d.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && d.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  });
  drawer.querySelectorAll(".m-acc").forEach(function (b) {
    b.addEventListener("click", function () {
      var sub = d.getElementById(b.getAttribute("aria-controls")), isOpen = b.getAttribute("aria-expanded") === "true";
      drawer.querySelectorAll(".m-acc[aria-expanded=true]").forEach(function (o) { if (o !== b) { o.setAttribute("aria-expanded", "false"); d.getElementById(o.getAttribute("aria-controls")).classList.remove("is-open"); } });
      b.setAttribute("aria-expanded", String(!isOpen)); sub.classList.toggle("is-open", !isOpen);
    });
  });
  matchMedia("(min-width:1180px)").addEventListener("change", function (m) { if (m.matches) closeDrawer(); });
})();
