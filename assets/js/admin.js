/* Admin dashboard: login, visual editor bridge, per-section undo/redo (3 steps),
   business details, theme, menu control, media library with size checks, publish. */
(function () {
  "use strict";
  var C = window.SITE_CONFIG, d = document, NV = window.NV;
  var $ = function (s, r) { return (r || d).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); };
  var MAX_STEPS = 3, SESSION_MS = 2 * 60 * 60 * 1000;
  var S = { slug: null, tenant: null, published: {}, draft: null, hist: {}, pages: [], sections: [], dev: "m", blobUrls: {}, pickSlot: null, pickSec: null };

  /* ------------------------------------------------ session & auth */
  function session() { try { var s = JSON.parse(sessionStorage.getItem("nv-admin") || "null"); if (s && s.exp > Date.now() && s.slug) return s; } catch (e) {} return null; }
  window.NV_ADMIN = { isAuthed: function () { return !!session(); } };
  async function sha256(s) { var b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return Array.prototype.map.call(new Uint8Array(b), function (x) { return x.toString(16).padStart(2, "0"); }).join(""); }
  function lockState() { try { return JSON.parse(localStorage.getItem("nv-lock") || '{"n":0,"until":0}'); } catch (e) { return { n: 0, until: 0 }; } }
  function setLock(v) { localStorage.setItem("nv-lock", JSON.stringify(v)); }

  $("#loginForm").addEventListener("submit", async function (e) {
    e.preventDefault();
    var msg = $("#loginMsg"), f = e.target, slug = f.slug.value.trim().toLowerCase(), pass = f.pass.value;
    var L = lockState();
    if (L.until > Date.now()) { msg.textContent = "Too many attempts. Try again in " + Math.ceil((L.until - Date.now()) / 1000) + " s."; return; }
    if (!/^[a-z0-9][a-z0-9-]{1,39}$/.test(slug)) { msg.textContent = "Check your customer ID."; return; }
    if (!window.crypto || !crypto.subtle) { msg.textContent = "The admin dashboard only works over https:// (GitHub Pages provides this)."; return; }
    msg.textContent = "Checking…";
    var rows = await NV.loadTenants();
    var row = rows.filter(function (r) { return String(r.customer_id).toLowerCase() === slug; })[0];
    var t = row && NV.rowToTenant(row);
    var ok = t && t.passHash && t.passHash.length === 64 && (await sha256(slug + ":" + pass)) === t.passHash;
    if (!ok) {
      L.n++; if (L.n >= 5) { L.until = Date.now() + 60000 * Math.min(30, Math.pow(2, L.n - 5)); }
      setLock(L); msg.textContent = t && !t.passHash ? "Admin access is not enabled for this customer." : "Customer ID or password is incorrect.";
      return;
    }
    setLock({ n: 0, until: 0 });
    sessionStorage.setItem("nv-admin", JSON.stringify({ slug: slug, exp: Date.now() + SESSION_MS }));
    f.reset(); start();
  });
  $("#logout").addEventListener("click", function () { sessionStorage.removeItem("nv-admin"); sessionStorage.removeItem("nv-gh-token"); location.reload(); });

  /* ------------------------------------------------ helpers */
  function clone(o) { return JSON.parse(JSON.stringify(o || {})); }
  function getPath(o, p) { for (var i = 0; i < p.length; i++) { if (o == null) return undefined; o = o[p[i]]; } return o; }
  function setPath(o, p, v) {
    for (var i = 0; i < p.length - 1; i++) { if (typeof o[p[i]] !== "object" || o[p[i]] === null) o[p[i]] = {}; o = o[p[i]]; }
    if (v === undefined) delete o[p[p.length - 1]]; else o[p[p.length - 1]] = clone({ v: v }).v;
  }
  function toast(t) { var el = d.createElement("div"); el.className = "toast"; el.textContent = t; d.body.appendChild(el); setTimeout(function () { el.remove(); }, 2600); }
  function el(tag, attrs, kids) {
    var n = d.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { if (k === "text") n.textContent = attrs[k]; else if (k === "on") Object.keys(attrs.on).forEach(function (ev) { n.addEventListener(ev, attrs.on[ev]); }); else n.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === "string" ? d.createTextNode(c) : c); });
    return n;
  }
  function fmtMB(b) { return (b / 1048576).toFixed(1) + " MB"; }

  /* ------------------------------------------------ draft storage */
  function draftKey() { return "nv-draft-" + S.slug; }
  function saveDraft() {
    S.draft.updatedAt = new Date().toISOString();
    try { localStorage.setItem(draftKey(), JSON.stringify(S.draft)); } catch (e) { toast("Could not save draft locally: " + e.message); }
    renderStatus();
  }
  function isDirty() { var a = clone(S.draft), b = clone(S.published); delete a.updatedAt; delete b.updatedAt; delete a.publishedAt; delete b.publishedAt; return JSON.stringify(a) !== JSON.stringify(b); }
  function renderStatus() {
    var st = $("#status"), dirty = isDirty();
    st.textContent = dirty ? "Unpublished changes (draft saved in this browser)" : "All changes published";
    st.classList.toggle("dirty", dirty);
    $("#ovDraft").textContent = dirty ? "You have unpublished changes. Open Publish to make them live." : "Your website matches the published version.";
  }

  /* ------------------------------------------------ IndexedDB for pending media blobs */
  var dbp;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) { var r = indexedDB.open("nv-media", 1); r.onupgradeneeded = function () { r.result.createObjectStore("files"); }; r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; });
    return dbp;
  }
  function idb(mode, fn) { return db().then(function (x) { return new Promise(function (res, rej) { var tx = x.transaction("files", mode), st = tx.objectStore("files"), r = fn(st); tx.oncomplete = function () { res(r && r.result); }; tx.onerror = function () { rej(tx.error); }; }); }); }
  function putBlob(path, blob) { return idb("readwrite", function (s) { return s.put(blob, path); }); }
  function getBlob(path) { return idb("readonly", function (s) { return s.get(path); }); }
  function delBlob(path) { return idb("readwrite", function (s) { return s.delete(path); }); }
  async function blobUrl(path) {
    if (S.blobUrls[path]) return S.blobUrls[path];
    var b = await getBlob(path); if (!b) return null;
    S.blobUrls[path] = URL.createObjectURL(b); return S.blobUrls[path];
  }
  /* content for preview: pending media paths -> blob: URLs */
  async function previewContent() {
    var c = clone(S.draft), pend = {};
    (c.media || []).forEach(function (m) { if (m.pending) Object.keys(m.files).forEach(function (k) { pend[m.files[k]] = 1; }); });
    async function fix(v) { return v && pend[v] ? (await blobUrl(v)) || v : v; }
    for (var slot in (c.img || {})) for (var k of ["d", "t", "m"]) c.img[slot][k] = await fix(c.img[slot][k]);
    for (var bk of ["heroVideoD", "heroVideoT", "heroVideoM", "showreelUrl"]) if (c.business && c.business[bk]) c.business[bk] = await fix(c.business[bk]);
    return c;
  }

  /* ------------------------------------------------ history (per section, 3 steps) */
  function H(sec) { return S.hist[sec] || (S.hist[sec] = { past: [], future: [] }); }
  function record(sec, path, after, coalesce) {
    var before = clone({ v: getPath(S.draft, path) }).v;
    var h = H(sec), last = h.past[h.past.length - 1], now = Date.now();
    if (coalesce && last && JSON.stringify(last.path) === JSON.stringify(path) && now - last.t < 2500) { last.after = after; last.t = now; }
    else { h.past.push({ path: path, before: before, after: after, t: now }); if (h.past.length > MAX_STEPS) h.past.shift(); }
    h.future = [];
    setPath(S.draft, path, after);
    saveDraft();
  }
  function undo(sec) { var h = H(sec), op = h.past.pop(); if (!op) return false; setPath(S.draft, op.path, op.before); h.future.push(op); if (h.future.length > MAX_STEPS) h.future.shift(); saveDraft(); return true; }
  function redo(sec) { var h = H(sec), op = h.future.pop(); if (!op) return false; setPath(S.draft, op.path, op.after); h.past.push(op); saveDraft(); return true; }
  function histCounts() { var o = {}; Object.keys(S.hist).forEach(function (k) { o[k] = { u: S.hist[k].past.length, r: S.hist[k].future.length }; }); return o; }
  function urButtons() {
    $$("[data-ur]").forEach(function (box) {
      var sec = box.getAttribute("data-ur"), h = H(sec);
      while (box.firstChild) box.removeChild(box.firstChild);
      box.appendChild(el("button", { type: "button", class: "a-btn a-btn--sm", text: "↶ Undo (" + h.past.length + ")", on: { click: function () { if (undo(sec)) afterChange(true); } } }));
      box.lastChild.disabled = !h.past.length;
      box.appendChild(el("button", { type: "button", class: "a-btn a-btn--sm", text: "↷ Redo (" + h.future.length + ")", on: { click: function () { if (redo(sec)) afterChange(true); } } }));
      box.lastChild.disabled = !h.future.length;
    });
  }
  function afterChange(rerenderForms, keepFocus) {
    pushPreview(keepFocus); urButtons(); renderSections();
    if (rerenderForms) { renderBusiness(); renderTheme(); renderMenu(); }
  }

  /* ------------------------------------------------ preview frame */
  var frame = $("#frame");
  async function pushPreview(keepFocus) {
    if (!frame.contentWindow) return;
    var c = await previewContent();
    frame.contentWindow.postMessage({ type: "nv-apply", content: c, history: histCounts(), keepFocus: !!keepFocus }, location.origin);
  }
  function loadPage(url) {
    var u = new URL(NV.url(url), location.href); u.searchParams.set("c", S.slug); u.searchParams.set("edit", "1");
    frame.src = u.pathname + u.search; S.sections = []; renderSections();
  }
  function fitFrame() {
    var w = { m: 390, t: 820, d: 1366 }[S.dev], stage = $("#stage"), avail = stage.clientWidth - 28, h = stage.clientHeight - 28;
    var sc = Math.min(1, avail / w);
    frame.style.width = w + "px"; frame.style.height = (h / sc) + "px"; frame.style.transform = "scale(" + sc + ")";
  }
  window.addEventListener("resize", fitFrame);
  $$("[data-dev]").forEach(function (b) { b.addEventListener("click", function () { S.dev = b.getAttribute("data-dev"); $$("[data-dev]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); }); fitFrame(); }); });
  $("#reloadFrame").addEventListener("click", function () { loadPage($("#pageSel").value); });
  $("#pageSel").addEventListener("change", function () { loadPage(this.value); });

  function secVisible(id) { var v = getPath(S.draft, ["sections", id]); return v === undefined ? (S.tenant.hiddenSections.indexOf(id) < 0) : !!v; }
  function secAction(act, id) {
    if (act === "toggle") record(id, ["sections", id], !secVisible(id));
    else if (act === "undo") undo(id); else if (act === "redo") redo(id);
    afterChange(false);
  }
  function renderSections() {
    var ul = $("#secList"); while (ul.firstChild) ul.removeChild(ul.firstChild);
    if (!S.sections.length) { ul.appendChild(el("li", { text: "Loading page…" })); return; }
    S.sections.forEach(function (s) {
      var h = H(s.id), vis = secVisible(s.id);
      var mk = function (t, act, dis) { var b = el("button", { type: "button", text: t, on: { click: function () { secAction(act, s.id); } } }); b.disabled = !!dis; return b; };
      ul.appendChild(el("li", { class: vis ? "" : "off" }, [el("span", { text: s.label }), el("span", { class: "btns" }, [mk(vis ? "Hide" : "Show", "toggle"), mk("↶" + (h.past.length || ""), "undo", !h.past.length), mk("↷" + (h.future.length || ""), "redo", !h.future.length)])]));
    });
  }

  window.addEventListener("message", function (e) {
    if (e.origin !== location.origin || e.source !== frame.contentWindow) return;
    var m = e.data || {};
    if (m.type === "nv-ready") { S.sections = m.sections || []; pushPreview(); renderSections(); }
    else if (m.type === "nv-text" && typeof m.key === "string" && /^[\w.\-]{1,120}$/.test(m.key)) { record(m.sec, ["text", m.key], String(m.value).slice(0, 2000), true); urButtons(); renderSections(); pushPreview(true); }
    else if (m.type === "nv-sec") secAction(m.act, m.sec);
    else if (m.type === "nv-pick-img") openPicker(m.slot, m.sec, m.alt);
    else if (m.type === "nv-open-tab") { showTab("business"); var f = $('[name="' + m.field + '"]', $("#bizForm")); if (f) f.focus(); }
    else if (m.type === "nv-nav") {
      var root = new URL(NV.url(""), location.href).pathname, rel = String(m.href || "").replace(root, "");
      if (S.pages.some(function (p) { return p.url === rel; })) { $("#pageSel").value = rel; loadPage(rel); }
    }
  });

  /* ------------------------------------------------ tabs */
  function showTab(name) {
    $$("[data-tab]").forEach(function (b) { b.setAttribute("aria-current", String(b.getAttribute("data-tab") === name)); });
    $$("[data-pane]").forEach(function (p) { p.hidden = p.getAttribute("data-pane") !== name; });
    if (name === "editor") { if (!frame.getAttribute("src") || frame.getAttribute("src") === "about:blank") loadPage($("#pageSel").value); setTimeout(fitFrame, 30); }
    if (name === "media") renderMedia();
  }
  $$("[data-tab]").forEach(function (b) { b.addEventListener("click", function () { showTab(b.getAttribute("data-tab")); }); });
  $$("[data-goto]").forEach(function (b) { b.addEventListener("click", function () { showTab(b.getAttribute("data-goto")); }); });

  /* ------------------------------------------------ business details */
  var BIZ = [
    ["Identity"], ["businessName", "Business name"], ["tagline", "Tagline"], ["brandLine", "Small line under logo"], ["designer", "Principal designer name"],
    ["Contact"], ["phone", "Phone number"], ["whatsapp", "WhatsApp number"], ["email", "Email address"], ["hours", "Opening hours"],
    ["Location"], ["address", "Full address", "full"], ["city", "City"], ["state", "State"], ["areas", "Areas served (comma separated)", "full"], ["mapQuery", "Google Maps search text (for the embedded map)", "full"], ["mapUrl", "Google Maps link (optional)", "full"],
    ["Social pages"], ["facebook", "Facebook URL"], ["instagram", "Instagram URL"], ["youtube", "YouTube URL"], ["pinterest", "Pinterest URL"], ["linkedin", "LinkedIn URL"],
    ["Highlights (trust strip)"], ["stat1Value", "Stat 1 number"], ["stat1Suffix", "Stat 1 suffix"], ["stat1Label", "Stat 1 label"], ["stat2Value", "Stat 2 number"], ["stat2Suffix", "Stat 2 suffix"], ["stat2Label", "Stat 2 label"],
    ["stat3Value", "Stat 3 number"], ["stat3Suffix", "Stat 3 suffix"], ["stat3Label", "Stat 3 label"], ["stat4Value", "Stat 4 number"], ["stat4Suffix", "Stat 4 suffix"], ["stat4Label", "Stat 4 label"],
    ["Prices (in lakhs, e.g. 4.5)"], ["price1", "1BHK starting price"], ["price2", "2BHK starting price"], ["price3", "3BHK starting price"],
    ["Videos"], ["showreelUrl", "Showreel (YouTube / Vimeo link, or pick an uploaded video in Media)", "full"], ["testimonialVideo", "Video testimonial (YouTube / Vimeo link)", "full"],
    ["heroVideoD", "Hero video – desktop (set from Media)"], ["heroVideoT", "Hero video – tablet (set from Media)"], ["heroVideoM", "Hero video – mobile (set from Media)"]
  ];
  function bizValue(k) { var v = getPath(S.draft, ["business", k]); return v !== undefined ? v : (S.tenant.business[k] || ""); }
  function renderBusiness() {
    var f = $("#bizForm"); while (f.firstChild) f.removeChild(f.firstChild);
    BIZ.forEach(function (row) {
      if (row.length === 1) { f.appendChild(el("legend", { text: row[0] })); return; }
      var inp = el("input", { name: row[0], maxlength: "300", value: bizValue(row[0]) });
      if (/^hero/.test(row[0])) inp.readOnly = true;
      if (/^(facebook|instagram|youtube|pinterest|linkedin|mapUrl)$/.test(row[0])) { inp.type = "url"; inp.placeholder = "https://"; }
      if (/^(phone|whatsapp)$/.test(row[0])) { inp.type = "tel"; }
      if (row[0] === "email") inp.type = "email";
      inp.addEventListener("change", function () {
        var v = inp.value.trim();
        if (inp.type === "url" && v && !NV.safeUrl(v)) { toast("Please enter a full https:// link"); inp.value = bizValue(row[0]); return; }
        record("business", ["business", row[0]], v); afterChange(false);
      });
      f.appendChild(el("label", { class: row[2] || "" }, [row[1], inp]));
    });
    urButtons();
  }

  /* ------------------------------------------------ theme */
  var COLORS = [["--c-ink", "Dark (header, footer)", "#17211f"], ["--c-ivory", "Page background", "#f6f1e9"], ["--c-surface", "Card background", "#fffdf9"], ["--c-terra", "Primary (buttons)", "#b4573d"], ["--c-brass", "Accent (lines, icons)", "#b8864b"], ["--c-text", "Body text", "#28302d"]];
  var PRESETS = [
    ["Kolam Brass", { "--c-ink": "#17211f", "--c-ivory": "#f6f1e9", "--c-surface": "#fffdf9", "--c-terra": "#b4573d", "--c-brass": "#b8864b", "--c-text": "#28302d" }],
    ["Teak & Sage", { "--c-ink": "#2b2620", "--c-ivory": "#f3f2ec", "--c-surface": "#ffffff", "--c-terra": "#6b7d5c", "--c-brass": "#a87b4f", "--c-text": "#2f2c28" }],
    ["Midnight Gold", { "--c-ink": "#101827", "--c-ivory": "#f5f3ef", "--c-surface": "#ffffff", "--c-terra": "#1f4e79", "--c-brass": "#c9a25e", "--c-text": "#1f2633" }],
    ["Terracotta Sun", { "--c-ink": "#3a1f17", "--c-ivory": "#fbf4ec", "--c-surface": "#fffaf5", "--c-terra": "#c4572e", "--c-brass": "#d39b4a", "--c-text": "#3a2a24" }],
    ["Monochrome", { "--c-ink": "#111111", "--c-ivory": "#f4f4f2", "--c-surface": "#ffffff", "--c-terra": "#222222", "--c-brass": "#9a9a9a", "--c-text": "#222222" }]
  ];
  function themeVal(k, def) { var v = getPath(S.draft, ["theme", k]); return v !== undefined ? v : (S.tenant.theme[k] || def); }
  function renderTheme() {
    var cf = $("#colorFields"); while (cf.firstChild) cf.removeChild(cf.firstChild);
    COLORS.forEach(function (c) {
      var i = el("input", { type: "color", value: themeVal(c[0], c[2]) });
      i.addEventListener("change", function () { record("theme", ["theme", c[0]], i.value); afterChange(false); renderThemePrev(); });
      cf.appendChild(el("label", {}, [c[1], i]));
    });
    var ff = $("#fontFields"); while (ff.firstChild) ff.removeChild(ff.firstChild);
    [["headFont", "Heading font", "Oswald"], ["bodyFont", "Body font", "Poppins"]].forEach(function (f) {
      var s = el("select", {}); C.fonts.forEach(function (n) { var o = el("option", { value: n, text: n }); if (n === themeVal(f[0], f[2])) o.selected = true; s.appendChild(o); });
      s.addEventListener("change", function () { record("theme", ["theme", f[0]], s.value); afterChange(false); renderThemePrev(); });
      ff.appendChild(el("label", {}, [f[1], s]));
    });
    var pr = $("#presets"); while (pr.firstChild) pr.removeChild(pr.firstChild);
    PRESETS.forEach(function (p) {
      var sw = el("i", {}, Object.keys(p[1]).slice(0, 5).map(function (k) { var b = el("b"); b.style.background = p[1][k]; return b; }));
      pr.appendChild(el("button", { type: "button", class: "preset", on: { click: function () { var t = clone(S.draft.theme || {}); Object.assign(t, p[1]); record("theme", ["theme"], t); afterChange(true); renderThemePrev(); } } }, [sw, p[0]]));
    });
    renderThemePrev(); urButtons();
  }
  function renderThemePrev() {
    var p = $("#themePrev"); NV.applyTheme && 0;
    p.style.background = themeVal("--c-ivory", "#f6f1e9"); p.style.color = themeVal("--c-text", "#28302d");
    $(".tp-h", p).style.fontFamily = '"' + themeVal("headFont", "Oswald") + '"'; $(".tp-h", p).style.color = themeVal("--c-ink", "#17211f");
    $(".tp-b", p).style.fontFamily = '"' + themeVal("bodyFont", "Poppins") + '"';
    $(".tp-btn", p).style.background = themeVal("--c-terra", "#b4573d");
    var fonts = [themeVal("headFont", "Oswald"), themeVal("bodyFont", "Poppins")].filter(function (f) { return C.fonts.indexOf(f) >= 0; });
    var l = $("link[data-admin-font]") || d.head.appendChild(el("link", { rel: "stylesheet", "data-admin-font": "" }));
    l.href = "https://fonts.googleapis.com/css2?" + fonts.map(function (f) { return "family=" + f.replace(/ /g, "+"); }).join("&") + "&display=swap";
  }

  /* ------------------------------------------------ menu & pages */
  function menuList() { var v = getPath(S.draft, ["menu", "visible"]); return Array.isArray(v) ? v : (S.tenant.visiblePages || null); }
  function renderMenu() {
    var box = $("#pageList"); while (box.firstChild) box.removeChild(box.firstChild);
    var list = menuList(), groups = {}, count = 0;
    S.pages.forEach(function (p) { var g = p.url.split("/")[0] || "main"; (groups[g] = groups[g] || []).push(p); });
    Object.keys(groups).forEach(function (g) {
      box.appendChild(el("h4", { text: g === "main" ? "Main" : g.replace(/-/g, " ") }));
      groups[g].forEach(function (p) {
        var on = !list || list.indexOf(p.url) >= 0 || p.url === ""; if (on) count++;
        var cb = el("input", { type: "checkbox" }); cb.checked = on; if (p.url === "") cb.disabled = true;
        cb.addEventListener("change", function () {
          var cur = menuList() ? menuList().slice() : S.pages.map(function (x) { return x.url; });
          if (cb.checked) { if (cur.indexOf(p.url) < 0) cur.push(p.url); } else cur = cur.filter(function (u) { return u !== p.url; });
          record("menu", ["menu", "visible"], cur); afterChange(true);
        });
        box.appendChild(el("label", {}, [cb, p.title + "  ", el("small", { class: "muted", text: "/" + p.url })]));
      });
    });
    $("#menuCount").textContent = count + " of " + S.pages.length + " pages shown in menus";
    urButtons();
  }
  $("#menuAll").addEventListener("click", function () { record("menu", ["menu", "visible"], S.pages.map(function (p) { return p.url; })); afterChange(true); });
  $("#menuNone").addEventListener("click", function () { record("menu", ["menu", "visible"], [""]); afterChange(true); });

  /* ------------------------------------------------ media */
  function media() { return S.draft.media || (S.draft.media = []); }
  function usage() {
    var u = { images: 0, videos: 0, bytes: 0 };
    media().forEach(function (m) { if (m.kind === "image") u.images++; else u.videos++; u.bytes += m.bytes || 0; });
    return u;
  }
  function renderQuota() {
    var q = S.tenant.quotas, u = usage(), box = $("#quota"); while (box.firstChild) box.removeChild(box.firstChild);
    [["Images", u.images, q.images, u.images + " / " + q.images], ["Videos", u.videos, q.videos, u.videos + " / " + q.videos], ["Storage", u.bytes, q.megabytes * 1048576, fmtMB(u.bytes) + " / " + (q.megabytes >= 1024 ? (q.megabytes / 1024) + " GB" : q.megabytes + " MB")]].forEach(function (r) {
      var p = el("progress", { max: String(r[2]), value: String(r[1]) });
      box.appendChild(el("div", { class: "meter" }, [el("strong", { text: r[0] + " " }), el("span", { class: "muted", text: r[3] }), p]));
    });
    $("#ovQuota").textContent = u.images + " of " + q.images + " images · " + u.videos + " of " + q.videos + " videos · " + fmtMB(u.bytes) + " used";
    $("#helpQuota").textContent = "Your plan includes " + q.images + " images, " + q.videos + " videos and " + (q.megabytes / 1024) + " GB of storage. Additional media is billed separately; contact your website provider to increase the limit.";
  }
  async function renderMedia() {
    renderQuota();
    var g = $("#mediaGrid"); while (g.firstChild) g.removeChild(g.firstChild);
    if (!media().length) { g.appendChild(el("p", { class: "muted", text: "No uploads yet." })); return; }
    for (var m of media().slice().reverse()) {
      var src = m.pending ? await blobUrl(m.files.m || m.files.d || m.files.t || m.files.v) : NV.mediaUrl(m.files.m || m.files.d || m.files.t || m.files.v);
      var prev = m.kind === "image" ? el("img", { src: src || "", alt: "" }) : el("video", { src: src || "", muted: "", playsinline: "" });
      var acts = el("div", {}, [el("strong", { text: m.name }), el("span", { class: "muted", text: (m.w || "?") + "×" + (m.h || "?") + " · " + fmtMB(m.bytes) })]);
      if (m.pending) acts.appendChild(el("span", { class: "tag", text: "Not yet published" }));
      if (m.kind === "video") {
        (function (m) {
          [["d", "Hero desktop"], ["t", "Hero tablet"], ["m", "Hero mobile"], ["reel", "Showreel"]].forEach(function (o) {
            acts.appendChild(el("button", { type: "button", class: "a-btn a-btn--sm", text: "Use as " + o[1], on: { click: function () {
              var key = o[0] === "reel" ? "showreelUrl" : "heroVideo" + o[0].toUpperCase();
              record("business", ["business", key], m.files.v); afterChange(true); toast("Video set as " + o[1]);
            } } }));
          });
        })(m);
      }
      (function (m) { acts.appendChild(el("button", { type: "button", class: "a-btn a-btn--sm a-btn--ghost", text: "Delete", on: { click: function () { deleteMedia(m); } } })); })(m);
      g.appendChild(el("div", { class: "mitem" }, [prev, acts]));
    }
  }
  async function deleteMedia(m) {
    var paths = Object.keys(m.files).map(function (k) { return m.files[k]; });
    var used = JSON.stringify(S.draft.img || {}) + JSON.stringify(S.draft.business || {});
    if (paths.some(function (p) { return used.indexOf(p) >= 0; }) && !confirm("This file is used on your website. Delete it anyway? The original image will be shown instead.")) return;
    S.draft.media = media().filter(function (x) { return x.id !== m.id; });
    Object.keys(S.draft.img || {}).forEach(function (s) { if (paths.indexOf(S.draft.img[s].d) >= 0 || paths.indexOf(S.draft.img[s].m) >= 0) delete S.draft.img[s]; });
    ["heroVideoD", "heroVideoT", "heroVideoM", "showreelUrl"].forEach(function (k) { if (S.draft.business && paths.indexOf(S.draft.business[k]) >= 0) delete S.draft.business[k]; });
    if (m.pending) for (var p of paths) await delBlob(p); else { S.draft.mediaDeleted = (S.draft.mediaDeleted || []).concat(paths); }
    saveDraft(); renderMedia(); afterChange(true);
  }

  /* file signature check: the extension and the browser's MIME type are not trusted */
  async function sniff(file) {
    var b = new Uint8Array(await file.slice(0, 16).arrayBuffer()), hex = Array.prototype.map.call(b, function (x) { return x.toString(16).padStart(2, "0"); }).join("");
    var asc = String.fromCharCode.apply(null, b);
    if (hex.indexOf("ffd8ff") === 0) return "image/jpeg";
    if (hex.indexOf("89504e470d0a1a0a") === 0) return "image/png";
    if (asc.slice(0, 4) === "RIFF" && asc.slice(8, 12) === "WEBP") return "image/webp";
    if (asc.slice(4, 8) === "ftyp") return "video/mp4";
    if (hex.indexOf("1a45dfa3") === 0) return "video/webm";
    return "";
  }
  var RATIO_NAMES = { d: "16:10 landscape", t: "5:4", m: "3:4 portrait" };
  function msgBox(box, ok, title, items, actions) {
    while (box.firstChild) box.removeChild(box.firstChild);
    var inner = el("div", { class: ok ? "good" : "bad" }, [el("strong", { text: title })]);
    if (items && items.length) inner.appendChild(el("ul", {}, items.map(function (t) { return el("li", { text: t }); })));
    if (actions) inner.appendChild(el("div", { class: "row" }, actions));
    box.appendChild(inner);
  }
  function loadImage(file) { return new Promise(function (res, rej) { var u = URL.createObjectURL(file), i = new Image(); i.onload = function () { res(i); }; i.onerror = function () { rej(new Error("Could not read this image")); }; i.src = u; }); }
  function cropTo(img, W, H) {
    var sw = img.naturalWidth, sh = img.naturalHeight, r = W / H, cw = sw, ch = sw / r;
    if (ch > sh) { ch = sh; cw = sh * r; }
    var c = d.createElement("canvas"); c.width = W; c.height = H;
    var x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(img, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, W, H);
    return new Promise(function (res) { c.toBlob(function (b) { res(b); }, "image/webp", 0.82); });
  }
  function checkQuota(addBytes, kind) {
    var q = S.tenant.quotas, u = usage();
    if (kind === "image" && u.images + 1 > q.images) return "You have used all " + q.images + " images in your plan. Delete unused images or contact your website provider to add more (billed extra).";
    if (kind === "video" && u.videos + 1 > q.videos) return "You have used all " + q.videos + " videos in your plan. Delete unused videos or contact your website provider to add more (billed extra).";
    if (u.bytes + addBytes > q.megabytes * 1048576) return "This upload would exceed your " + (q.megabytes / 1024) + " GB storage. Delete unused media or contact your website provider (billed extra).";
    return "";
  }
  /* returns a media item, or null after showing guidance */
  async function processUpload(file, kind, box) {
    var R = C.media, type = await sniff(file), isImg = kind.indexOf("image") === 0;
    if (isImg && !/^image\//.test(type)) { msgBox(box, false, "This file is not a JPG, PNG or WebP photo.", ["Please export the photo as JPG or WebP and try again."]); return null; }
    if (!isImg && !/^video\//.test(type)) { msgBox(box, false, "This file is not an MP4 or WebM video.", ["Convert it with HandBrake (free) using the H.264 MP4 preset."]); return null; }
    if (isImg && file.size > R.maxImageMB * 1048576) { msgBox(box, false, "The photo is larger than " + R.maxImageMB + " MB.", ["Compress it first, for example at squoosh.app (WebP, quality 80)."]); return null; }
    if (!isImg && file.size > R.maxVideoMB * 1048576) { msgBox(box, false, "The video is larger than " + R.maxVideoMB + " MB.", ["Shorten it to 6–10 seconds, remove audio and export at RF 26 in HandBrake."]); return null; }
    var id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6), base = C.uploadsDir + S.slug + "/" + id;
    if (isImg) {
      var img = await loadImage(file), w = img.naturalWidth, h = img.naturalHeight, variant = kind.split("-")[1];
      var need = variant === "auto" ? { d: R.image.d, t: R.image.t, m: R.image.m } : (function () { var o = {}; o[variant] = R.image[variant]; return o; })();
      var problems = [];
      Object.keys(need).forEach(function (v) {
        var W = need[v][0], Hh = need[v][1], cover = Math.min(w / W, h / Hh);
        if (cover < 1) problems.push(v.toUpperCase() === "D" ? "Desktop" : v === "t" ? "Tablet" : "Mobile");
      });
      if (variant !== "auto") {
        var want = R.image[variant][0] / R.image[variant][1], got = w / h;
        if (Math.abs(got - want) / want > 0.03) problems.push("Shape is " + (got).toFixed(2) + ":1 but this slot needs " + RATIO_NAMES[variant] + " (" + R.image[variant][0] + "×" + R.image[variant][1] + ")");
      }
      var proceed = !problems.length;
      if (!proceed) {
        var go = await new Promise(function (res) {
          msgBox(box, false, "This photo is " + w + "×" + h + " px and does not match the required size.", problems.map(function (p) { return p.indexOf("Shape") === 0 ? p : p + " needs at least " + R.image[p === "Desktop" ? "d" : p === "Tablet" ? "t" : "m"].join("×") + " px"; })
            .concat(["Fix: crop to the shape above and export at the minimum size using Squoosh, Canva (Resize) or Photopea (Image → Canvas size).", "Or click “Fix automatically”: we centre-crop and resize it for you (small photos may look soft)."]),
            [el("button", { type: "button", class: "a-btn a-btn--primary a-btn--sm", text: "Fix automatically", on: { click: function () { res(true); } } }), el("button", { type: "button", class: "a-btn a-btn--sm", text: "Cancel", on: { click: function () { res(false); } } })]);
        });
        if (!go) { msgBox(box, false, "Upload cancelled.", []); return null; }
      }
      var files = {}, bytes = 0, blobs = {};
      for (var v of Object.keys(need)) { var b = await cropTo(img, need[v][0], need[v][1]); blobs[v] = b; bytes += b.size; files[v] = base + "-" + v + ".webp"; }
      var qe = checkQuota(bytes, "image"); if (qe) { msgBox(box, false, "Limit reached", [qe]); return null; }
      for (v in blobs) await putBlob(files[v], blobs[v]);
      var item = { id: id, kind: "image", name: file.name.slice(0, 60), w: w, h: h, bytes: bytes, files: files, pending: true, created: new Date().toISOString() };
      media().push(item); saveDraft();
      msgBox(box, true, "Photo ready (" + Object.keys(files).length + " sizes created, " + fmtMB(bytes) + "). It goes live when you publish.", []);
      return item;
    }
    // video
    var vv = kind.split("-")[1], url = URL.createObjectURL(file);
    var meta = await new Promise(function (res) { var v = d.createElement("video"); v.preload = "metadata"; v.onloadedmetadata = function () { res({ w: v.videoWidth, h: v.videoHeight, s: v.duration }); }; v.onerror = function () { res(null); }; v.src = url; });
    if (!meta) { msgBox(box, false, "This video could not be read by the browser.", ["Export as MP4 (H.264) with HandBrake and try again."]); return null; }
    var issues = [];
    if (vv !== "reel") {
      var VW = R.video[vv][0], VH = R.video[vv][1], wantR = VW / VH, gotR = meta.w / meta.h, minW = { d: 1280, t: 1024, m: 720 }[vv];
      if (Math.abs(gotR - wantR) / wantR > 0.03) issues.push("Shape is " + meta.w + "×" + meta.h + "; this slot needs " + { d: "16:9", t: "4:3", m: "9:16 portrait" }[vv] + " (ideal " + VW + "×" + VH + ").");
      if (meta.w < minW) issues.push("Width must be at least " + minW + " px.");
      if (meta.s > R.maxVideoSeconds) issues.push("Hero videos should be at most " + R.maxVideoSeconds + " seconds (this one is " + Math.round(meta.s) + " s).");
    }
    if (issues.length) {
      var cmd = vv === "m" ? 'ffmpeg -i in.mp4 -vf "crop=ih*9/16:ih,scale=720:1280" -an -t 10 -c:v libx264 -crf 26 out-mobile.mp4'
              : vv === "t" ? 'ffmpeg -i in.mp4 -vf "crop=ih*4/3:ih,scale=1280:960" -an -t 10 -c:v libx264 -crf 26 out-tablet.mp4'
              : 'ffmpeg -i in.mp4 -vf "crop=iw:iw*9/16,scale=1920:1080" -an -t 10 -c:v libx264 -crf 26 out-desktop.mp4';
      msgBox(box, false, "This video does not match the required size.", issues.concat(["Fix with HandBrake (free): Dimensions → Cropping “Custom” to the shape above, set the size, Video → H.264 RF 26, remove the audio track, trim to 6–10 s.", "Or with ffmpeg: " + cmd]));
      return null;
    }
    var qv = checkQuota(file.size, "video"); if (qv) { msgBox(box, false, "Limit reached", [qv]); return null; }
    var ext = type === "video/webm" ? "webm" : "mp4", path = base + "." + ext;
    await putBlob(path, file);
    var vitem = { id: id, kind: "video", variant: vv, name: file.name.slice(0, 60), w: meta.w, h: meta.h, seconds: Math.round(meta.s), bytes: file.size, files: { v: path }, pending: true, created: new Date().toISOString() };
    media().push(vitem); saveDraft();
    msgBox(box, true, "Video ready. Use the buttons on it below to place it, then publish.", []);
    return vitem;
  }
  $("#upFile").addEventListener("change", async function () {
    var f = this.files[0]; if (!f) return;
    var it = await processUpload(f, $("#upKind").value, $("#upMsg")); this.value = "";
    if (it) renderMedia();
  });

  /* ------------------------------------------------ image picker */
  var stock = null;
  async function openPicker(slot, sec, alt) {
    S.pickSlot = slot; S.pickSec = sec;
    var cur = getPath(S.draft, ["img", slot]);
    $("#pickAlt").value = (cur && cur.alt) || alt || ""; $("#pickMsg").textContent = "";
    var mine = $("#pickMine"); while (mine.firstChild) mine.removeChild(mine.firstChild);
    var imgs = media().filter(function (m) { return m.kind === "image" && m.files.d && m.files.m; });
    if (!imgs.length) mine.appendChild(el("p", { class: "muted", text: "No uploaded photos yet. Use “Upload new photo”." }));
    for (var m of imgs) {
      var src = m.pending ? await blobUrl(m.files.m) : NV.mediaUrl(m.files.m);
      (function (m) { mine.appendChild(el("button", { type: "button", "aria-label": "Use " + m.name, on: { click: function () { assign({ d: m.files.d, t: m.files.t || m.files.d, m: m.files.m }); } } }, [el("img", { src: src || "", alt: "" })])); })(m);
    }
    var st = $("#pickStock");
    if (!stock) {
      try { stock = (await (await fetch(NV.url("data/image-manifest.json"))).json()).images; } catch (e) { stock = []; }
      stock.forEach(function (s) { st.appendChild(el("button", { type: "button", "aria-label": s.alt, on: { click: function () { assign({ d: s.files.d, t: s.files.t, m: s.files.m }, s.alt); } } }, [el("img", { src: NV.url(s.files.m), alt: "" })])); });
    }
    $("#picker").hidden = false; $("#pickAlt").focus();
  }
  function assign(files, alt) {
    var a = $("#pickAlt").value.trim() || alt || "";
    record(S.pickSec || "page", ["img", S.pickSlot], { d: files.d, t: files.t, m: files.m, alt: a.slice(0, 200) });
    closePicker(); afterChange(false); toast("Image updated");
  }
  function closePicker() { $("#picker").hidden = true; }
  $("#picker").addEventListener("click", function (e) { if (e.target.id === "picker" || e.target.hasAttribute("data-close")) closePicker(); });
  $("#picker").addEventListener("keydown", function (e) { if (e.key === "Escape") closePicker(); });
  $("#pickReset").addEventListener("click", function () { record(S.pickSec || "page", ["img", S.pickSlot], undefined); closePicker(); afterChange(false); });
  $("#pickAlt").addEventListener("change", function () {
    var cur = getPath(S.draft, ["img", S.pickSlot]); if (!cur) return;
    var n = clone(cur); n.alt = this.value.trim().slice(0, 200); record(S.pickSec || "page", ["img", S.pickSlot], n); afterChange(false);
  });
  $("#pickUpload").addEventListener("change", async function () {
    var f = this.files[0]; if (!f) return;
    var it = await processUpload(f, "image-auto", $("#pickMsg")); this.value = "";
    if (it) assign({ d: it.files.d, t: it.files.t, m: it.files.m }, $("#pickAlt").value);
  });

  /* ------------------------------------------------ publish (GitHub Contents API) */
  ["ghOwner", "ghRepo", "ghBranch"].forEach(function (id) {
    var inp = $("#" + id); inp.value = localStorage.getItem("nv-" + id) || (C.github[{ ghOwner: "owner", ghRepo: "repo", ghBranch: "branch" }[id]] || inp.value);
    inp.addEventListener("change", function () { localStorage.setItem("nv-" + id, inp.value.trim()); });
  });
  $("#ghToken").value = sessionStorage.getItem("nv-gh-token") || "";
  $("#ghToken").addEventListener("change", function () { sessionStorage.setItem("nv-gh-token", this.value.trim()); });
  function log(t, cls) { $("#pubLog").appendChild(el("li", { class: cls || "", text: t })); }
  function b64Blob(blob) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(String(r.result).split(",")[1]); }; r.onerror = rej; r.readAsDataURL(blob); }); }
  function b64Text(s) { var bytes = new TextEncoder().encode(s), bin = ""; for (var i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(bin); }
  async function gh(method, path, body) {
    var o = $("#ghOwner").value.trim(), r = $("#ghRepo").value.trim(), br = $("#ghBranch").value.trim() || "main", tok = $("#ghToken").value.trim();
    if (!/^[\w.-]+$/.test(o) || !/^[\w.-]+$/.test(r)) throw new Error("Check the GitHub owner and repository names.");
    if (!tok) throw new Error("Enter the publishing key.");
    var url = "https://api.github.com/repos/" + o + "/" + r + "/contents/" + path.split("/").map(encodeURIComponent).join("/");
    if (method === "GET") url += "?ref=" + encodeURIComponent(br);
    var res = await fetch(url, { method: method, headers: { "Authorization": "Bearer " + tok, "Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" }, body: body ? JSON.stringify(Object.assign({ branch: br }, body)) : undefined });
    if (method === "GET" && res.status === 404) return null;
    if (!res.ok) { var j = {}; try { j = await res.json(); } catch (e) {} throw new Error("GitHub " + res.status + ": " + (j.message || res.statusText)); }
    return res.json();
  }
  async function sha(path) { var j = await gh("GET", path); return j && j.sha; }
  $("#publishBtn").addEventListener("click", async function () {
    var btn = this; btn.disabled = true; var L = $("#pubLog"); while (L.firstChild) L.removeChild(L.firstChild);
    try {
      if (!/^[\w.-]+$/.test($("#ghOwner").value.trim()) || !/^[\w.-]+$/.test($("#ghRepo").value.trim())) throw new Error("Enter the GitHub owner and repository names first.");
      if (!$("#ghToken").value.trim()) throw new Error("Enter the publishing key first.");
      var root = "", pend = media().filter(function (m) { return m.pending; });
      for (var m of pend) {
        for (var k of Object.keys(m.files)) {
          var p = m.files[k], blob = await getBlob(p); if (!blob) throw new Error("Missing local file for " + m.name + ". Upload it again.");
          log("Uploading " + p + " (" + fmtMB(blob.size) + ")…");
          await gh("PUT", root + p, { message: "Media upload for " + S.slug, content: await b64Blob(blob), sha: (await sha(root + p)) || undefined });
        }
      }
      for (var dp of (S.draft.mediaDeleted || [])) { var s2 = await sha(dp); if (s2) { log("Removing " + dp + "…"); await gh("DELETE", dp, { message: "Remove media for " + S.slug, sha: s2 }); } }
      var out = clone(S.draft); out.media = (out.media || []).map(function (m) { delete m.pending; return m; }); delete out.mediaDeleted; out.publishedAt = new Date().toISOString();
      var cpath = C.contentDir + S.slug + ".json";
      log("Saving content " + cpath + "…");
      await gh("PUT", cpath, { message: "Publish website content for " + S.slug, content: b64Text(JSON.stringify(out, null, 1)), sha: (await sha(cpath)) || undefined });
      for (m of pend) for (k of Object.keys(m.files)) await delBlob(m.files[k]);
      S.draft = out; S.published = clone(out); saveDraft();
      log("Published. Your live website updates in about a minute.", "ok"); toast("Published");
      renderMedia();
    } catch (e) { log(e.message, "err"); }
    btn.disabled = false;
  });
  $("#exportBtn").addEventListener("click", function () {
    var a = el("a", { href: URL.createObjectURL(new Blob([JSON.stringify(S.draft, null, 1)], { type: "application/json" })), download: S.slug + ".json" }); d.body.appendChild(a); a.click(); a.remove();
  });
  $("#importFile").addEventListener("change", async function () {
    var f = this.files[0]; if (!f) return;
    try {
      var j = JSON.parse(await f.text()), ok = {};
      ["text", "img", "sections", "business", "theme", "menu", "media"].forEach(function (k) { if (j[k] && typeof j[k] === "object") ok[k] = j[k]; });
      S.draft = ok; S.hist = {}; saveDraft(); afterChange(true); toast("Draft imported");
    } catch (e) { toast("That file is not a valid draft."); }
    this.value = "";
  });
  $("#discardBtn").addEventListener("click", function () {
    if (!confirm("Discard all unpublished changes?")) return;
    S.draft = clone(S.published); S.hist = {}; saveDraft(); afterChange(true); toast("Draft discarded");
  });

  /* ------------------------------------------------ start */
  async function start() {
    var s = session(); if (!s) { $("#login").hidden = false; $("#app").hidden = true; return; }
    S.slug = s.slug;
    var rows = await NV.loadTenants(), row = rows.filter(function (r) { return String(r.customer_id).toLowerCase() === S.slug; })[0];
    if (!row) { sessionStorage.removeItem("nv-admin"); location.reload(); return; }
    S.tenant = NV.rowToTenant(row); NV.tenant = S.tenant;
    S.published = await NV.loadContent(S.slug);
    try { S.draft = JSON.parse(localStorage.getItem(draftKey()) || "null"); } catch (e) { S.draft = null; }
    if (!S.draft) S.draft = clone(S.published);
    try { S.pages = await (await fetch(NV.url("data/pages.json"), { cache: "no-cache" })).json(); } catch (e) { S.pages = [{ url: "", title: "Home" }]; }
    var sel = $("#pageSel"); while (sel.firstChild) sel.removeChild(sel.firstChild);
    S.pages.forEach(function (p) { sel.appendChild(el("option", { value: p.url, text: (p.title || "Home") + "  —  /" + p.url })); });
    $("#login").hidden = true; $("#app").hidden = false;
    $("#tName").textContent = S.tenant.business.businessName || S.slug;
    var live = new URL(NV.url(""), location.href); live.searchParams.set("c", S.slug);
    $("#liveLink").href = live.href; $("#uniqueUrl").textContent = live.href;
    $("#copyUrl").onclick = function () { navigator.clipboard && navigator.clipboard.writeText(live.href).then(function () { toast("Link copied"); }); };
    renderStatus(); renderBusiness(); renderTheme(); renderMenu(); renderQuota(); urButtons();
    setInterval(function () { if (!session()) { toast("Session expired"); setTimeout(function () { location.reload(); }, 1200); } }, 60000);
  }
  if (d.readyState === "complete") start(); else d.addEventListener("DOMContentLoaded", function () { setTimeout(start, 0); });
})();
