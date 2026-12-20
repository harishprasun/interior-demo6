document.getElementById("pw").addEventListener("submit", async function (e) {
  e.preventDefault();
  var s = this.slug.value.trim().toLowerCase(), p = this.pass.value;
  var b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s + ":" + p));
  document.getElementById("out").textContent = Array.prototype.map.call(new Uint8Array(b), function (x) { return x.toString(16).padStart(2, "0"); }).join("");
});
