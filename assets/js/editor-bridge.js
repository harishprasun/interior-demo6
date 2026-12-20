/* Visual editing inside the admin dashboard's preview frame.
   Only activates when ?edit=1, the page is framed by our own /admin/ page
   (same origin) and that page has an authenticated session. */
(function () {
  "use strict";
  var d = document;
  if (!/[?&]edit=1/.test(location.search) || window.parent === window) return;
  var admin;
  try { admin = window.parent.NV_ADMIN; if (!admin || !admin.isAuthed() || window.parent.location.origin !== location.origin) return; } catch (e) { return; }
  var post = function (m) { window.parent.postMessage(m, location.origin); };
  var timers = {};
  d.documentElement.classList.add("is-editing");

  function secOf(el) { var s = el.closest("[data-sec]"); return s ? s.getAttribute("data-sec") : "page"; }

  function makeEditable() {
    d.querySelectorAll("[data-k]").forEach(function (el) {
      if (el.getAttribute("data-edit-ready")) return;
      el.setAttribute("data-edit-ready", "1");
      if (el.classList.contains("split")) { el.textContent = el.getAttribute("aria-label") || el.textContent; el.classList.remove("split"); el.removeAttribute("aria-label"); }
      try { el.contentEditable = "plaintext-only"; } catch (e) { el.contentEditable = "true"; }
      if (el.contentEditable !== "plaintext-only") el.contentEditable = "true";
      el.spellcheck = true;
      el.addEventListener("paste", function (e) { e.preventDefault(); var t = (e.clipboardData || window.clipboardData).getData("text/plain"); d.execCommand("insertText", false, t.slice(0, 2000)); });
      el.addEventListener("keydown", function (e) { if (e.key === "Enter" && !/^(P|BLOCKQUOTE)$/.test(el.tagName)) { e.preventDefault(); el.blur(); } });
      el.addEventListener("input", function () {
        var k = el.getAttribute("data-k");
        clearTimeout(timers[k]);
        timers[k] = setTimeout(function () { post({ type: "nv-text", key: k, value: el.textContent.slice(0, 2000), sec: secOf(el), page: d.documentElement.getAttribute("data-page") }); }, 350);
      });
      el.addEventListener("focus", function () { post({ type: "nv-focus", sec: secOf(el) }); });
    });
    d.querySelectorAll("picture[data-img]").forEach(function (p) {
      if (p.getAttribute("data-edit-ready")) return;
      p.setAttribute("data-edit-ready", "1");
      var tag = d.createElement("button"); tag.type = "button"; tag.className = "nv-imgbtn";
      var slide = p.closest(".hero__slide, .reel__img"), n = slide ? Array.prototype.indexOf.call(slide.parentElement.children, slide) : -1;
      tag.textContent = n >= 0 ? "Change image " + (n + 1) : "Change image";
      if (n >= 0) tag.style.setProperty("--n", n);
      tag.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); post({ type: "nv-pick-img", slot: p.getAttribute("data-img"), sec: secOf(p), alt: (p.querySelector("img") || {}).alt || "" }); });
      p.appendChild(tag);
    });
    d.querySelectorAll("[data-bind]").forEach(function (el) {
      el.classList.add("nv-bound"); el.title = "Business detail – edit in the Business details tab";
      el.addEventListener("click", function (e) { e.preventDefault(); post({ type: "nv-open-tab", tab: "business", field: el.getAttribute("data-bind") }); });
    });
    d.querySelectorAll("[data-sec]").forEach(function (s) {
      if (s.querySelector(":scope > .nv-sectool")) return;
      var id = s.getAttribute("data-sec"), bar = d.createElement("div"); bar.className = "nv-sectool";
      var lbl = d.createElement("span"); lbl.textContent = s.getAttribute("data-sec-label") || id; bar.appendChild(lbl);
      [["toggle", s.hidden ? "Show" : "Hide"], ["undo", "↶ Undo"], ["redo", "↷ Redo"]].forEach(function (a) {
        var b = d.createElement("button"); b.type = "button"; b.textContent = a[1]; b.setAttribute("data-act", a[0]);
        b.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); post({ type: "nv-sec", act: a[0], sec: id, label: lbl.textContent }); });
        bar.appendChild(b);
      });
      s.insertBefore(bar, s.firstChild);
    });
  }
  /* links: do not navigate away inside the editor (use the page picker) */
  d.addEventListener("click", function (e) {
    if (e.target.closest(".nv-imgbtn, .nv-sectool")) return;
    var a = e.target.closest("a"); if (!a) return;
    if (a.isContentEditable || a.querySelector("[contenteditable]")) { e.preventDefault(); return; }
    e.preventDefault();
    var h = a.getAttribute("href") || "";
    if (h && !/^(tel:|mailto:|https?:|#)/.test(h)) post({ type: "nv-nav", href: new URL(h, location.href).pathname });
  }, true);

  window.addEventListener("message", function (e) {
    if (e.origin !== location.origin || e.source !== window.parent) return;
    var m = e.data || {};
    if (m.type === "nv-apply" && window.NV && NV.tenant) {
      var active = d.activeElement && d.activeElement.getAttribute && d.activeElement.getAttribute("data-k");
      NV.applyAll(m.content, { skipKey: m.keepFocus ? active : null });
      d.querySelectorAll("[data-sec]").forEach(function (s) { var b = s.querySelector(":scope > .nv-sectool [data-act=toggle]"); if (b) b.textContent = s.hidden ? "Show" : "Hide"; });
      if (m.history) d.querySelectorAll(".nv-sectool").forEach(function (bar) {
        var id = bar.parentElement.getAttribute("data-sec"), h = m.history[id] || { u: 0, r: 0 };
        bar.querySelector("[data-act=undo]").disabled = !h.u; bar.querySelector("[data-act=redo]").disabled = !h.r;
        bar.querySelector("[data-act=undo]").textContent = "↶ Undo" + (h.u ? " (" + h.u + ")" : "");
        bar.querySelector("[data-act=redo]").textContent = "↷ Redo" + (h.r ? " (" + h.r + ")" : "");
      });
    }
  });
  d.addEventListener("nv:ready", function () {
    makeEditable();
    var secs = []; d.querySelectorAll("[data-sec]").forEach(function (s) { secs.push({ id: s.getAttribute("data-sec"), label: s.getAttribute("data-sec-label") || s.getAttribute("data-sec") }); });
    post({ type: "nv-ready", page: d.documentElement.getAttribute("data-page"), path: location.pathname, sections: secs });
  });
})();
