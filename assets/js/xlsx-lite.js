/* Minimal, dependency-free .xlsx reader (first-row headers -> objects).
   Uses the browser's built-in DecompressionStream for ZIP "deflate" entries. */
(function () {
  "use strict";
  var dec = new TextDecoder("utf-8");
  function u16(b, o) { return b[o] | (b[o + 1] << 8); }
  function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }
  async function inflate(data) {
    var ds = new DecompressionStream("deflate-raw");
    var stream = new Blob([data]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  async function unzip(buf) {
    var b = new Uint8Array(buf), eocd = -1;
    for (var i = b.length - 22; i >= Math.max(0, b.length - 66000); i--) { if (u32(b, i) === 0x06054b50) { eocd = i; break; } }
    if (eocd < 0) throw new Error("Not a zip/xlsx file");
    var n = u16(b, eocd + 10), off = u32(b, eocd + 16), files = {};
    for (var k = 0; k < n; k++) {
      if (u32(b, off) !== 0x02014b50) throw new Error("Bad central directory");
      var method = u16(b, off + 10), csize = u32(b, off + 20), nlen = u16(b, off + 28), elen = u16(b, off + 30), clen = u16(b, off + 32), lho = u32(b, off + 42);
      var name = dec.decode(b.subarray(off + 46, off + 46 + nlen));
      var start = lho + 30 + u16(b, lho + 26) + u16(b, lho + 28);
      files[name] = { method: method, data: b.subarray(start, start + csize) };
      off += 46 + nlen + elen + clen;
    }
    return {
      text: async function (name) {
        var f = files[name]; if (!f) return null;
        var raw = f.method === 8 ? await inflate(f.data) : f.data;
        return dec.decode(raw);
      }
    };
  }
  function xml(s) { return new DOMParser().parseFromString(s, "application/xml"); }
  function colIndex(ref) { var m = /^([A-Z]+)/.exec(ref), n = 0; for (var i = 0; i < m[1].length; i++) n = n * 26 + (m[1].charCodeAt(i) - 64); return n - 1; }
  async function read(buf) {
    var z = await unzip(buf), shared = [];
    var ss = await z.text("xl/sharedStrings.xml");
    if (ss) { var sis = xml(ss).getElementsByTagName("si"); for (var i = 0; i < sis.length; i++) { var ts = sis[i].getElementsByTagName("t"), s = ""; for (var j = 0; j < ts.length; j++) s += ts[j].textContent; shared.push(s); } }
    var wb = xml(await z.text("xl/workbook.xml")), rels = xml(await z.text("xl/_rels/workbook.xml.rels"));
    var relMap = {}, rl = rels.getElementsByTagName("Relationship");
    for (i = 0; i < rl.length; i++) relMap[rl[i].getAttribute("Id")] = rl[i].getAttribute("Target");
    var sheets = wb.getElementsByTagName("sheet"), out = {};
    for (i = 0; i < sheets.length; i++) {
      var rid = sheets[i].getAttribute("r:id") || sheets[i].getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
      var target = relMap[rid].replace(/^\/?xl\//, "").replace(/^\//, "");
      var doc = xml(await z.text("xl/" + target)), rows = [], rs = doc.getElementsByTagName("row");
      for (var r = 0; r < rs.length; r++) {
        var cells = rs[r].getElementsByTagName("c"), row = [];
        for (var c = 0; c < cells.length; c++) {
          var cell = cells[c], t = cell.getAttribute("t"), v = cell.getElementsByTagName("v")[0], val = "";
          if (t === "s") val = shared[+v.textContent] || "";
          else if (t === "inlineStr") { var it = cell.getElementsByTagName("t"); val = it.length ? it[0].textContent : ""; }
          else if (v) val = v.textContent;
          row[colIndex(cell.getAttribute("r"))] = val;
        }
        rows.push(row);
      }
      out[sheets[i].getAttribute("name")] = rows;
    }
    return out;
  }
  function toObjects(rows) {
    if (!rows || !rows.length) return [];
    var head = rows[0].map(function (h) { return String(h || "").trim(); });
    return rows.slice(1).filter(function (r) { return r && r.some(function (x) { return x !== undefined && String(x).trim() !== ""; }); })
      .map(function (r) { var o = {}; head.forEach(function (h, i) { if (h) o[h] = r[i] === undefined ? "" : String(r[i]).trim(); }); return o; });
  }
  window.XLSXLite = { read: read, toObjects: toObjects };
})();
