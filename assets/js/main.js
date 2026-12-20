/* Hero slider, split-text animation, counters, showreel, enquiry form */
(function () {
  "use strict";
  var d = document, C = window.SITE_CONFIG, reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* split headline words for the reveal animation (text only, no HTML) */
  function split() {
    d.querySelectorAll(".split").forEach(function (el) {
      if (el.getAttribute("data-split-done") === "1" || el.isContentEditable) return;
      var words = el.textContent.trim().split(/\s+/);
      while (el.firstChild) el.removeChild(el.firstChild);
      words.forEach(function (w, i) {
        var o = d.createElement("span"); o.className = "w"; var inner = d.createElement("span"); inner.textContent = w; inner.style.setProperty("--i", i);
        o.appendChild(inner); el.appendChild(o); if (i < words.length - 1) el.appendChild(d.createTextNode(" "));
      });
      el.setAttribute("data-split-done", "1");
      el.setAttribute("aria-label", words.join(" "));
    });
  }

  /* hero slideshow */
  function hero() {
    var box = d.querySelector("[data-hero]"); if (!box) return;
    var slides = box.querySelectorAll(".hero__slide"), dots = d.querySelectorAll("[data-hero-dots] button"), i = 0, timer;
    function go(n) {
      slides[i].classList.remove("is-on"); dots[i] && dots[i].removeAttribute("aria-current");
      i = (n + slides.length) % slides.length;
      slides[i].classList.add("is-on"); dots[i] && dots[i].setAttribute("aria-current", "true");
    }
    function start() { if (reduce || box.classList.contains("has-video")) return; clearInterval(timer); timer = setInterval(function () { go(i + 1); }, 6500); }
    dots.forEach(function (b, n) { b.addEventListener("click", function () { go(n); start(); }); });
    d.addEventListener("visibilitychange", function () { d.hidden ? clearInterval(timer) : start(); });
    start();
  }

  /* number counters: animate once when scrolled into view (scroll listener, no observers) */
  function counters() {
    var els = Array.prototype.slice.call(d.querySelectorAll("[data-count]"));
    if (!els.length) return;
    function tick() {
      els = els.filter(function (el) {
        var r = el.getBoundingClientRect();
        if (r.top > innerHeight || r.bottom < 0) return true;
        var end = parseFloat(String(el.textContent).replace(/[^\d.]/g, "")); if (isNaN(end) || reduce) return false;
        var t0 = performance.now(), dec = (String(end).split(".")[1] || "").length;
        (function step(t) { var p = Math.min(1, (t - t0) / 1400); el.textContent = (end * (1 - Math.pow(1 - p, 3))).toFixed(dec); if (p < 1) requestAnimationFrame(step); })(t0);
        return false;
      });
      if (!els.length) window.removeEventListener("scroll", tick);
    }
    window.addEventListener("scroll", tick, { passive: true }); tick();
  }

  /* showreel: YouTube / Vimeo / uploaded MP4, configured per customer */
  function reel() {
    var frame = d.querySelector("[data-reel]"), btn = d.querySelector("[data-play]"); if (!frame || !btn) return;
    btn.addEventListener("click", function () {
      if (d.documentElement.classList.contains("is-editing")) return;
      var u = (window.NV && NV.business && NV.business.showreelUrl) || "";
      var emb = NV.videoEmbed(u), file = NV.mediaUrl(u);
      if (emb) {
        var f = d.createElement("iframe"); f.src = emb + "&autoplay=1"; f.title = "Showreel video"; f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
        frame.appendChild(f); btn.hidden = true;
      } else if (file) {
        var v = d.createElement("video"); v.src = file; v.controls = true; v.autoplay = true; v.playsInline = true; v.setAttribute("controlslist", "nodownload"); v.setAttribute("disablepictureinpicture", "");
        v.addEventListener("contextmenu", function (e) { e.preventDefault(); });
        frame.appendChild(v); btn.hidden = true;
      } else {
        btn.setAttribute("aria-label", "Showreel coming soon"); btn.classList.add("is-empty");
        var note = frame.querySelector(".reel__note");
        if (!note) { note = d.createElement("p"); note.className = "reel__note"; note.textContent = "Showreel video coming soon."; frame.appendChild(note); }
      }
    });
  }

  /* enquiry form -> WhatsApp (optional free form service) */
  function forms() {
    d.querySelectorAll("form[data-enquiry]").forEach(function (f) {
      var msg = f.querySelector("[data-form-msg]");
      var date = f.querySelector("input[type=date]"); if (date) date.min = new Date().toISOString().slice(0, 10);
      f.addEventListener("submit", function (e) {
        e.preventDefault(); msg.className = "form-msg"; msg.textContent = "";
        var data = {}; new FormData(f).forEach(function (v, k) { data[k] = String(v).replace(/[<>]/g, "").trim().slice(0, 600); });
        if (data.name.length < 2) return fail("Please enter your name.", "name");
        if (!/^[+]?[\d ]{8,16}$/.test(data.phone)) return fail("Please enter a valid phone number.", "phone");
        if (!data.service) return fail("Please choose a service.", "service");
        var lines = ["New enquiry from the website", "Name: " + data.name, "Phone: " + data.phone, "Service: " + data.service];
        if (data.date) lines.push("Preferred site visit: " + data.date);
        if (data.location) lines.push("Location: " + data.location);
        if (data.message) lines.push("Message: " + data.message);
        var text = lines.join("\n");
        if (C.formEndpoint && /^https:\/\//.test(C.formEndpoint)) {
          fetch(C.formEndpoint, { method: "POST", headers: { "Accept": "application/json", "Content-Type": "application/json" }, body: JSON.stringify(data) }).catch(function () {});
        }
        var url = NV.waLink(NV.business || {}, text);
        msg.textContent = "Opening WhatsApp…";
        window.open(url, "_blank", "noopener");
        f.reset();
      });
      function fail(t, field) { msg.className = "form-msg err"; msg.textContent = t; var el = f.elements[field]; if (el) el.focus(); }
    });
  }

  d.querySelectorAll("[data-year]").forEach(function (e) { e.textContent = new Date().getFullYear(); });
  d.querySelectorAll("[data-root-link]").forEach(function (a) { a.setAttribute("href", (window.NV && NV.root) || "./"); });
  split(); hero(); reel(); forms();
  d.addEventListener("nv:applied", split);
  d.addEventListener("nv:ready", counters);
})();
