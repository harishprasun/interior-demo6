# Security & anti-copy checklist

Status legend: ✅ implemented and tested · ⚠️ limitation you should know about

## What an attacker can and cannot do on a static site

There is **no database and no server code**, so SQL injection, server-side URL manipulation and database theft are not possible.
Everything a visitor changes in Chrome DevTools only changes **their own copy in their own browser** – it never reaches other visitors
or the files on GitHub. The only way to change the live site is a commit to the GitHub repository (protected by GitHub login / token).

## Checklist

| # | Threat | Protection | Test |
|---|---|---|---|
| 1 | SQL / NoSQL injection | No database; nothing executes queries | ✅ n/a by design |
| 2 | Cross-site scripting (XSS) from Excel / published content / admin input | All values inserted with `textContent` / validated attributes; **no `innerHTML`** with data anywhere | ✅ automated test injected `<img onerror>`, `<script>`, `<svg onload>` into text, phone, map, video, alt text – rendered as plain text |
| 3 | `javascript:` / `data:` URLs in social links, map links, images, videos | `safeUrl()` allows only `https:`, `tel:`, `mailto:`; media paths must match `assets/images|uploads/…(webp|jpg|png|mp4|webm)` | ✅ tested: payloads dropped, original images kept |
| 4 | CSS injection through theme colours / fonts | Colours must match `#rrggbb`; fonts must be in the whitelist in `site-config.js` | ✅ tested `red;background:url(…)` and `Evil"; } body{display:none}` – ignored |
| 5 | URL poisoning / manipulation (`?c=`) | Customer ID must match `^[a-z0-9][a-z0-9-]{1,39}$`; anything else is ignored; IDs only select rows, never paths outside `data/content/` | ✅ tested `?c=<script>…` |
| 6 | Inline script injection | Content-Security-Policy on every page: `script-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, limited `frame-src` / `connect-src` | ✅ static check: 0 inline scripts, 0 inline event handlers, CSP on all 76 HTML files |
| 7 | Clickjacking (site framed by another domain) | Frame-buster in `guard.js` (only the same-origin admin may frame pages) | ✅ |
| 8 | Unauthorised editing | `?edit=1` only works inside `/admin/` with a signed-in session; admin login rate-limited (5 tries → growing lock-out); publishing needs a GitHub token | ✅ tested `?edit=1` alone does nothing |
| 9 | Malicious uploads (SVG with script, renamed .exe) | File signature (magic bytes) checked: only JPEG/PNG/WebP images, MP4/WebM videos; SVG refused; images re-encoded through canvas to WebP (strips metadata) | ✅ |
| 10 | Quota abuse | 200 images / 30 videos / 1 GB enforced in the uploader | ⚠️ client-side; final control is that only token holders can publish |
| 11 | Token leakage | Token kept in `sessionStorage` (tab only), never written to files; `referrer` policy `no-referrer` on admin | ✅ |
| 12 | Admin password strength | SHA-256(customerId:password); helper requires ≥10 chars | ⚠️ the hash is in a public file, so use long passwords; the password is not what protects the live site – the token is |
| 13 | Search-engine indexing of admin/data | `robots.txt` disallows `/admin/`, `/data/`; admin pages `noindex` | ✅ |
| 14 | Mixed content | `upgrade-insecure-requests` in CSP; GitHub Pages enforces HTTPS | ✅ |
| 15 | Third-party scripts | None. No analytics, no CDNs; fonts self-hosted (extra admin-chosen fonts load CSS from Google Fonts only) | ✅ |

## Anti-copy measures (deterrents)

| Measure | Effect |
|---|---|
| Domain licence lock (`guard.js` + `allowedHosts`) | A site saved with HTTrack/wget/“Save as”, or re-hosted elsewhere, shows a blank “not authorised” page – tested |
| Content hidden until the licence check passes | Mirrored HTML opened offline renders nothing |
| `robots.txt` blocks AI crawlers and site copiers | GPTBot, ClaudeBot, CCBot, Google-Extended, PerplexityBot, Bytespider, HTTrack, Wget, WebCopier, SiteSucker… |
| `noai, noimageai` robots meta | Opt-out signal for AI training |
| Right-click, drag, long-press callout, Ctrl/Cmd+S/U/P, F12, Ctrl+Shift+I/J/C blocked | tested |
| Transparent shield over every photo; lightbox image also shielded | “Save image as” saves nothing useful |
| Images blurred when DevTools is docked open (desktop) | |
| Videos: `controlslist="nodownload"`, no picture-in-picture, right-click blocked | |
| Printing disabled via print stylesheet | |
| Large text copy (>200 characters) blocked | |

⚠️ **Honest limitation:** anything a browser can display can ultimately be captured (screenshots, network inspector, disabling JavaScript).
These measures stop casual copying and break automated mirrors, but cannot make copying impossible. Also, a **public** GitHub repository can
be downloaded directly from github.com – for stronger protection host from a **private repository** (GitHub Pages on private repos needs a paid
GitHub plan) or put the site behind Cloudflare with bot protection and hot-link protection.

## Before delivering to a customer

- [ ] `allowedHosts` contains only your real domain(s); `localhost` removed
- [ ] Demo passwords changed in `tenants.xlsx`
- [ ] Customer has its own repository + its own fine-grained token (Contents read/write, that repo only)
- [ ] GitHub account protected with 2-factor authentication
- [ ] Branch protection on `main` if several people have write access
- [ ] Real phone / WhatsApp / address entered; sample stats, prices and testimonials replaced
