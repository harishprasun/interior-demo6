/* Licence guard + copy deterrents. Loaded synchronously in <head>.
   NOTE: nothing shown in a browser can be made 100% uncopyable; this raises
   the effort a lot and makes mirrored / re-hosted copies render blank. */
(function () {
  "use strict";
  var C = window.SITE_CONFIG; // not loaded yet in head; read lazily
  var d = document, h = d.documentElement, loc = window.location;
  function cfg() { return window.SITE_CONFIG || {}; }
  function hostAllowed() {
    var c = cfg();
    if (loc.protocol === "file:") return !!c.allowFileProtocol;
    var host = loc.hostname.toLowerCase();
    var list = c.allowedHosts || [];
    for (var i = 0; i < list.length; i++) {
      var p = String(list[i]).toLowerCase();
      if (p === host) return true;
      if (p.indexOf("*.") === 0 && host.slice(-(p.length - 1)) === p.slice(1)) return true;
    }
    return false;
  }
  function deny() {
    try { console.warn("[site] host not authorised:", loc.hostname); } catch (e) {}
    var b = d.body; if (!b) return;
    while (b.firstChild) b.removeChild(b.firstChild);
    var m = d.createElement("div"); m.className = "gate-msg";
    m.textContent = "This copy of the website is not authorised.";
    b.appendChild(m); h.classList.add("denied");
  }
  /* frame busting: only our own admin may frame the site */
  try {
    if (window.top !== window.self) {
      var same = false; try { same = window.top.location.origin === loc.origin; } catch (e) { same = false; }
      if (!same) { window.top.location = window.self.location; }
    }
  } catch (e) {}

  d.addEventListener("DOMContentLoaded", function () {
    if (!hostAllowed()) { deny(); return; }
    window.__NV_LICENSED = true;
    h.classList.add("ok");
    var P = (cfg().protection || {});
    var editing = /[?&]edit=1/.test(loc.search) || /\/admin\//.test(loc.pathname);
    if (editing) return;
    if (P.disableRightClick) {
      d.addEventListener("contextmenu", function (e) { e.preventDefault(); });
      d.addEventListener("dragstart", function (e) { if (e.target && (e.target.tagName === "IMG" || e.target.tagName === "VIDEO")) e.preventDefault(); });
      d.addEventListener("copy", function (e) { var s = String(window.getSelection() || ""); if (s.length > 200) { e.preventDefault(); } });
    }
    if (P.disableShortcuts) {
      d.addEventListener("keydown", function (e) {
        var k = (e.key || "").toLowerCase(), mod = e.ctrlKey || e.metaKey;
        if (k === "f12" || (mod && (k === "s" || k === "u" || k === "p")) || (mod && e.shiftKey && (k === "i" || k === "j" || k === "c")) || (e.metaKey && e.altKey && (k === "i" || k === "j" || k === "u"))) {
          e.preventDefault(); e.stopPropagation();
        }
      }, true);
    }
    if (P.blurOnDevtools) {
      var check = function () {
        var open = (window.outerWidth - window.innerWidth > 170) || (window.outerHeight - window.innerHeight > 200);
        d.body.classList.toggle("devtools", open && window.innerWidth > 900);
      };
      window.addEventListener("resize", check); check();
    }
  });
})();
