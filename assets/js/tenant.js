/* Multi-tenancy: every customer gets a unique URL  …/?c=<customer_id>
   Business details come from data/tenants.xlsx, published edits from
   data/content/<customer_id>.json. All values are inserted with
   textContent / validated attributes only (no innerHTML). */
(function () {
  "use strict";
  var C = window.SITE_CONFIG, d = document, root = d.documentElement.getAttribute("data-root") || "";
  var NV = window.NV = window.NV || {};
  var SLUG_RE = /^[a-z0-9][a-z0-9-]{1,39}$/;
  var COLOR_RE = /^#[0-9a-fA-F]{6}$/;
  var COLMAP = {
    business_name: "businessName", tagline: "tagline", brand_line: "brandLine", designer_name: "designer", phone: "phone", whatsapp: "whatsapp", email: "email",
    address: "address", city: "city", state: "state", areas_served: "areas", hours: "hours", map_query: "mapQuery", map_url: "mapUrl",
    facebook: "facebook", instagram: "instagram", youtube: "youtube", pinterest: "pinterest", linkedin: "linkedin",
    stat1_value: "stat1Value", stat1_suffix: "stat1Suffix", stat1_label: "stat1Label", stat2_value: "stat2Value", stat2_suffix: "stat2Suffix", stat2_label: "stat2Label",
    stat3_value: "stat3Value", stat3_suffix: "stat3Suffix", stat3_label: "stat3Label", stat4_value: "stat4Value", stat4_suffix: "stat4Suffix", stat4_label: "stat4Label",
    price1: "price1", price2: "price2", price3: "price3", hero_video_desktop: "heroVideoD", hero_video_tablet: "heroVideoT", hero_video_mobile: "heroVideoM",
    showreel_url: "showreelUrl", testimonial_video: "testimonialVideo"
  };
  var THEMEMAP = { color_ink: "--c-ink", color_background: "--c-ivory", color_surface: "--c-surface", color_primary: "--c-terra", color_accent: "--c-brass", color_text: "--c-text" };

  NV.root = root;
  NV.url = function (p) { return root + String(p || "").replace(/^\/+/, ""); };
  NV.slugFromUrl = function () {
    var q = new URLSearchParams(location.search).get("c");
    if (q !== null) { q = q.toLowerCase().trim(); if (SLUG_RE.test(q)) { try { sessionStorage.setItem("nv-tenant", q); } catch (e) {} return q; } }
    try { var s = sessionStorage.getItem("nv-tenant"); if (s && SLUG_RE.test(s)) return s; } catch (e) {}
    return C.defaultTenant;
  };
  /* ---------- safe URL helpers ---------- */
  NV.safeUrl = function (u, allowRelative) {
    if (!u) return "";
    u = String(u).trim();
    try {
      var x = new URL(u, location.href);
      if (x.protocol === "https:" || x.protocol === "tel:" || x.protocol === "mailto:") return x.href;
      if (allowRelative && x.origin === location.origin) return x.href;
    } catch (e) {}
    return "";
  };
  NV.mediaUrl = function (p) {               // uploaded/published media: only same-site relative paths or blob: (admin preview)
    if (!p) return "";
    p = String(p);
    if (/^blob:/.test(p) && p.indexOf("blob:" + location.origin) === 0) return p;
    if (/^(assets\/(images|uploads)\/)[\w\-\/\.]+\.(webp|jpe?g|png|mp4|webm)$/i.test(p) && p.indexOf("..") < 0) return NV.url(p);
    return "";
  };
  NV.digits = function (s) { return String(s || "").replace(/[^\d+]/g, ""); };

  /* ---------- data loading ---------- */
  NV.loadTenants = async function () {
    try {
      if (!("DecompressionStream" in window)) throw new Error("no xlsx support");
      var r = await fetch(NV.url(C.tenantsXlsx), { cache: "no-cache" });
      if (!r.ok) throw new Error("xlsx " + r.status);
      var book = await XLSXLite.read(await r.arrayBuffer());
      var rows = XLSXLite.toObjects(book.Customers || book[Object.keys(book)[0]]);
      return rows;
    } catch (e) {
      console.warn("[tenant] xlsx unavailable, using JSON fallback", e.message);
      var j = await fetch(NV.url(C.tenantsJson), { cache: "no-cache" });
      return j.ok ? j.json() : [];
    }
  };
  NV.loadContent = async function (slug) {
    try { var r = await fetch(NV.url(C.contentDir + slug + ".json"), { cache: "no-cache" }); if (r.ok) return await r.json(); } catch (e) {}
    return {};
  };
  NV.rowToTenant = function (row) {
    var t = { id: row.customer_id, active: !/^(no|false|0|inactive)$/i.test(row.active || "yes"), business: {}, theme: {}, raw: row };
    Object.keys(COLMAP).forEach(function (k) { if (row[k] !== undefined && row[k] !== "") t.business[COLMAP[k]] = row[k]; });
    Object.keys(THEMEMAP).forEach(function (k) { if (COLOR_RE.test(row[k] || "")) t.theme[THEMEMAP[k]] = row[k]; });
    if (row.heading_font) t.theme.headFont = row.heading_font;
    if (row.body_font) t.theme.bodyFont = row.body_font;
    t.hiddenSections = String(row.hidden_sections || "").split(/[,\s]+/).filter(Boolean);
    var vp = String(row.visible_pages || "all").trim();
    t.visiblePages = /^all$/i.test(vp) || !vp ? null : vp.split(/[,\s]+/).filter(Boolean).map(function (u) { return u.replace(/^\/+/, "").replace(/index\.html$/, ""); });
    t.quotas = { images: +row.quota_images || C.quotas.images, videos: +row.quota_videos || C.quotas.videos, megabytes: +row.quota_mb || C.quotas.megabytes };
    t.passHash = String(row.admin_password_sha256 || "").toLowerCase();
    return t;
  };

  /* ---------- apply ---------- */
  function setText(el, v) { if (el.textContent !== v) el.textContent = v; }
  function loadFonts(list) {
    var ok = list.filter(function (f) { return C.fonts.indexOf(f) >= 0; });
    if (!ok.length) return;
    var href = "https://fonts.googleapis.com/css2?" + ok.map(function (f) { return "family=" + encodeURIComponent(f).replace(/%20/g, "+") + ":wght@300;400;500;600"; }).join("&") + "&display=swap";
    var l = d.querySelector("link[data-font-extra]");
    if (!l) { l = d.createElement("link"); l.rel = "stylesheet"; l.setAttribute("data-font-extra", ""); d.head.appendChild(l); }
    if (l.href !== href) l.href = href;
  }
  NV.applyTheme = function (theme) {
    var s = d.documentElement.style;
    Object.keys(theme || {}).forEach(function (k) { if (k.indexOf("--c-") === 0 && COLOR_RE.test(theme[k])) s.setProperty(k, theme[k]); });
    var fonts = [];
    if (theme.headFont && C.fonts.indexOf(theme.headFont) >= 0) { s.setProperty("--f-head", '"' + theme.headFont + '", sans-serif'); fonts.push(theme.headFont); }
    if (theme.bodyFont && C.fonts.indexOf(theme.bodyFont) >= 0) { s.setProperty("--f-body", '"' + theme.bodyFont + '", system-ui, sans-serif'); fonts.push(theme.bodyFont); }
    loadFonts(fonts);
  };
  function waLink(b, text) {
    var n = NV.digits(b.whatsapp || b.phone).replace(/^\+/, "");
    if (n.length === 10) n = "91" + n;
    return "https://wa.me/" + n + (text ? "?text=" + encodeURIComponent(text) : "");
  }
  NV.waLink = waLink;
  NV.applyBusiness = function (b) {
    d.querySelectorAll("[data-bind]").forEach(function (el) {
      var k = el.getAttribute("data-bind"); if (b[k] !== undefined && b[k] !== "") setText(el, String(b[k]));
    });
    var hrefs = {
      tel: b.phone ? "tel:" + NV.digits(b.phone) : "", wa: (b.whatsapp || b.phone) ? waLink(b, "Hi " + (b.businessName || "") + ", I would like to discuss an interior project.") : "",
      mail: b.email ? "mailto:" + b.email : "",
      map: NV.safeUrl(b.mapUrl) || (b.mapQuery || b.address ? "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(b.mapQuery || b.address) : ""),
      facebook: NV.safeUrl(b.facebook), instagram: NV.safeUrl(b.instagram), youtube: NV.safeUrl(b.youtube), pinterest: NV.safeUrl(b.pinterest), linkedin: NV.safeUrl(b.linkedin)
    };
    d.querySelectorAll("[data-href]").forEach(function (el) {
      var k = el.getAttribute("data-href"), v = hrefs[k];
      if (v) { el.setAttribute("href", NV.safeUrl(v) || "#"); el.hidden = false; }
      else if (["facebook", "instagram", "youtube", "pinterest", "linkedin"].indexOf(k) >= 0 && el.closest(".social")) el.hidden = true;
    });
    var q = b.mapQuery || b.address;
    d.querySelectorAll("iframe[data-map]").forEach(function (f) {
      if (!q) return;
      var src = "https://www.google.com/maps?q=" + encodeURIComponent(q) + "&output=embed";
      if (f.getAttribute("src") !== src) f.setAttribute("src", src);
    });
    var areas = String(b.areas || "").split(/\s*,\s*/).filter(Boolean);
    d.querySelectorAll("[data-areas]").forEach(function (ul) {
      if (!areas.length || /^\[/.test(areas[0])) return;
      while (ul.firstChild) ul.removeChild(ul.firstChild);
      areas.forEach(function (a) { var li = d.createElement("li"); li.textContent = a; ul.appendChild(li); });
    });
    if (b.businessName) {
      var parts = d.title.split(" | "); if (parts.length === 2) d.title = d.documentElement.getAttribute("data-page") === "home" ? b.businessName + " | " + parts[1] : parts[0] + " | " + b.businessName;
    }
    // LocalBusiness JSON-LD for the active customer
    d.querySelectorAll("script[data-ld]").forEach(function (s) {
      try {
        var j = JSON.parse(s.textContent);
        if (!j["@type"] || String(j["@type"]).indexOf("LocalBusiness") < 0) return;
        j.name = b.businessName || j.name; j.telephone = b.phone || ""; j.email = b.email || "";
        j.address = { "@type": "PostalAddress", streetAddress: b.address || "", addressLocality: b.city || "", addressRegion: b.state || "Tamil Nadu", addressCountry: "IN" };
        if (areas.length) j.areaServed = areas;
        j.sameAs = ["facebook", "instagram", "youtube", "pinterest", "linkedin"].map(function (k) { return hrefs[k]; }).filter(Boolean);
        s.textContent = JSON.stringify(j);
      } catch (e) {}
    });
  };
  NV.applyContent = function (c, opts) {
    c = c || {};
    opts = opts || {};
    var text = c.text || {};
    d.querySelectorAll("[data-k]").forEach(function (el) {
      var k = el.getAttribute("data-k");
      if (!el.hasAttribute("data-k-orig")) el.setAttribute("data-k-orig", el.textContent);
      var v = Object.prototype.hasOwnProperty.call(text, k) ? String(text[k]).slice(0, 2000) : el.getAttribute("data-k-orig");
      if (opts.skipKey === k) return;
      if (el.textContent !== v) { el.textContent = v; el.removeAttribute("data-split-done"); }
    });
    var img = c.img || {};
    d.querySelectorAll("picture[data-img]").forEach(function (p) {
      var o = img[p.getAttribute("data-img")], im = p.querySelector("img"), srcs = p.querySelectorAll("source");
      if (!p.hasAttribute("data-orig")) p.setAttribute("data-orig", JSON.stringify({ d: srcs[0] ? srcs[0].getAttribute("srcset") : "", t: srcs[1] ? srcs[1].getAttribute("srcset") : "", m: im.getAttribute("src"), alt: im.getAttribute("alt") }));
      var orig = JSON.parse(p.getAttribute("data-orig"));
      var dU = o && NV.mediaUrl(o.d), tU = o && NV.mediaUrl(o.t || o.d), mU = o && NV.mediaUrl(o.m || o.t || o.d);
      if (srcs[0]) srcs[0].setAttribute("srcset", dU || orig.d);
      if (srcs[1]) srcs[1].setAttribute("srcset", tU || orig.t);
      if (im.getAttribute("src") !== (mU || orig.m)) im.setAttribute("src", mU || orig.m);
      im.setAttribute("alt", (o && o.alt) ? String(o.alt).slice(0, 200) : orig.alt);
      var btn = p.closest("[data-lb-open]"); if (btn && dU) btn.setAttribute("data-full", dU);
    });
    var hidden = (NV.tenant && NV.tenant.hiddenSections) || [];
    var secs = c.sections || {};
    d.querySelectorAll("[data-sec]").forEach(function (s) {
      var id = s.getAttribute("data-sec");
      var vis = Object.prototype.hasOwnProperty.call(secs, id) ? !!secs[id] : hidden.indexOf(id) < 0;
      s.hidden = !vis;
    });
    NV.applyMenu((c.menu && Array.isArray(c.menu.visible)) ? c.menu.visible : ((NV.tenant && NV.tenant.visiblePages) || null));
  };
  /* menu control: admin override (content.menu.visible) > tenants.xlsx visible_pages > all */
  NV.pageVisible = function (u, list) {
    if (u === "" || !list) return true;
    return list.indexOf(u) >= 0;
  };
  NV.applyMenu = function (list) {
    d.querySelectorAll("[data-nav]").forEach(function (li) {
      var u = li.getAttribute("data-nav");
      li.classList.toggle("is-hidden-nav", !NV.pageVisible(u, list));
    });
    // a mega/accordion parent stays visible if any child is visible
    d.querySelectorAll(".nav__list > li[data-nav], .drawer__body > ul > li[data-nav]").forEach(function (li) {
      var kids = li.querySelectorAll("li[data-nav]:not(.is-hidden-nav)");
      if (li.querySelector("[data-mega], .m-sub") && kids.length) li.classList.remove("is-hidden-nav");
    });
  };
  NV.applyMedia = function (b) {
    var hero = d.querySelector("[data-hero]");
    if (hero && (b.heroVideoD || b.heroVideoM || b.heroVideoT)) {
      var mq = matchMedia("(min-width:1024px)").matches ? "D" : matchMedia("(min-width:600px)").matches ? "T" : "M";
      var src = NV.mediaUrl(b["heroVideo" + mq] || b.heroVideoD || b.heroVideoT || b.heroVideoM);
      var v = hero.querySelector("video");
      if (src && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        if (!v) { v = d.createElement("video"); v.muted = true; v.loop = true; v.autoplay = true; v.playsInline = true; v.setAttribute("playsinline", ""); v.setAttribute("muted", ""); v.setAttribute("disablepictureinpicture", ""); v.setAttribute("controlslist", "nodownload noplaybackrate"); hero.appendChild(v); }
        if (v.getAttribute("src") !== src) { v.setAttribute("src", src); v.play().catch(function () {}); }
        hero.classList.add("has-video");
      } else if (v) { v.remove(); hero.classList.remove("has-video"); }
    }
    d.querySelectorAll("[data-yt-slot]").forEach(function (box) {
      var id = NV.videoEmbed(b[box.getAttribute("data-yt-slot")]);
      var card = box.closest("[data-video-testimonial]") || box;
      if (!id) { card.hidden = true; return; }
      card.hidden = false;
      if (box.querySelector("iframe")) return;
      var f = d.createElement("iframe"); f.src = id; f.title = "Client video testimonial"; f.loading = "eager";
      f.allow = "encrypted-media; picture-in-picture; fullscreen"; f.referrerPolicy = "strict-origin-when-cross-origin"; box.appendChild(f);
    });
  };
  /* YouTube / Vimeo URL or ID -> privacy-friendly embed URL; anything else -> "" */
  NV.videoEmbed = function (u) {
    if (!u) return "";
    u = String(u).trim();
    var m = /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/.exec(u) || /^([\w-]{11})$/.exec(u);
    if (m) return "https://www.youtube-nocookie.com/embed/" + m[1] + "?rel=0&modestbranding=1";
    m = /vimeo\.com\/(?:video\/)?(\d{6,12})/.exec(u);
    if (m) return "https://player.vimeo.com/video/" + m[1] + "?dnt=1";
    return "";
  };
  /* keep the customer id on every internal link so the unique URL survives navigation */
  NV.rewriteLinks = function (slug) {
    if (slug === C.defaultTenant && !new URLSearchParams(location.search).has("c")) return;
    d.querySelectorAll("a[href]").forEach(function (a) {
      var h = a.getAttribute("href");
      if (!h || /^(#|tel:|mailto:|https?:|\/\/)/i.test(h)) return;
      try {
        var x = new URL(h, location.href);
        if (x.origin !== location.origin) return;
        x.searchParams.set("c", slug);
        if (/[?&]edit=1/.test(location.search)) x.searchParams.set("edit", "1");
        a.setAttribute("href", x.pathname + x.search + x.hash);
      } catch (e) {}
    });
  };
  NV.merge = function (t, content) {
    var b = {}; Object.assign(b, C.business, t.business, (content && content.business) || {});
    var th = {}; Object.assign(th, t.theme, (content && content.theme) || {});
    return { business: b, theme: th };
  };
  NV.applyAll = function (content, opts) {
    var m = NV.merge(NV.tenant, content);
    NV.business = m.business;
    NV.applyTheme(m.theme); NV.applyBusiness(m.business); NV.applyContent(content, opts); NV.applyMedia(m.business);
    d.dispatchEvent(new CustomEvent("nv:applied"));
  };
  function inactive() {
    var m = d.createElement("div"); m.className = "gate-msg";
    m.textContent = "This demo is no longer active. Please contact the website owner.";
    d.body.appendChild(m);
  }
  async function boot() {
    if (!window.__NV_LICENSED) return;               // guard.js refused this host
    if (d.documentElement.getAttribute("data-page") === "admin") return;
    var slug = NV.slugFromUrl();
    NV.slug = slug;
    var rows = [], content = {};
    try { var res = await Promise.all([NV.loadTenants(), NV.loadContent(slug)]); rows = res[0]; content = res[1]; } catch (e) { console.warn(e); }
    var row = rows.filter(function (r) { return String(r.customer_id || "").toLowerCase() === slug; })[0]
           || rows.filter(function (r) { return String(r.customer_id || "").toLowerCase() === C.defaultTenant; })[0] || { customer_id: slug };
    NV.tenant = NV.rowToTenant(row);
    NV.rows = rows;
    if (!NV.tenant.active) { inactive(); return; }
    NV.published = content || {};
    NV.applyAll(NV.published);
    NV.rewriteLinks(slug);
    d.documentElement.classList.add("tenant-ready");
    d.dispatchEvent(new CustomEvent("nv:ready"));
  }
  if (d.readyState === "complete") boot(); else d.addEventListener("DOMContentLoaded", boot);
})();
