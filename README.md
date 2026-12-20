# Nivasa Interiors – multi-customer interior design website

A static website for GitHub Pages (HTML5, CSS3, vanilla JavaScript; no build step, no frameworks, no database).
"Nivasa Interiors" is a dummy demo name. Every customer gets their own unique URL, and their business
details, theme, fonts, visible sections and menu are read from **`data/tenants.xlsx`**.

* 73 indexable pages + 404 + admin dashboard (see `/sitemap/` or `sitemap.xml`)
* 84 licensed Unsplash photographs, each in three art-directed crops: desktop 16:10, tablet 5:4, mobile 3:4
* Fonts: Oswald (headings) + Poppins (body), the same pairing as the reference site, self-hosted

---

## 1. Put it on GitHub Pages

1. Create a repository (for example `interior-demo`) and upload **everything inside this folder** (including the hidden `.nojekyll`).
2. GitHub → Settings → Pages → Source: *Deploy from a branch* → `main` / root.
3. Your address will be `https://<username>.github.io/<repo>/`. Run once (Python 3):
   `python tools/set-domain.py https://<username>.github.io/<repo>/`
   This updates canonical/OG links, `sitemap.xml`, `robots.txt`, the 404 base path **and the licence domain** in `assets/js/site-config.js`.
   (Without Python: find-and-replace `https://your-username.github.io/your-repo/` in all files, set `allowedHosts` in `assets/js/site-config.js`, and set `<base href="/<repo>/">` in `404.html`.)
4. Commit. The site is live in about a minute.

> The site deliberately **does not render** on any domain that is not in `allowedHosts` (anti-cloning). To preview locally run
> `python -m http.server 8080` in the folder **and temporarily add `"localhost"` to `allowedHosts`** – remove it again before publishing.
> Opening `index.html` by double-click (file://) is blocked on purpose for the same reason.

## 2. Customers and unique URLs (multi-tenancy)

* Open `data/tenants.xlsx`, sheet **Customers**. One row = one customer. The **Instructions** sheet explains every column.
* Customer link: `https://<username>.github.io/<repo>/?c=<customer_id>` – e.g. `?c=sri-vinayaga-interiors`.
  The ID sticks as the visitor moves between pages, and every internal link carries it.
* No `?c=` → the `defaultTenant` from `site-config.js` (`demo`).
* `active = no` switches a link off ("This demo is no longer active").
* Save the sheet as .xlsx, replace `data/tenants.xlsx`, commit. The browser reads the Excel file directly (`assets/js/xlsx-lite.js`).
* Sample rows: `demo` (password `Demo@2026`), `sri-vinayaga-interiors` (different theme/fonts, pricing hidden, 12-page menu, password `Kovai@2026`),
  `marina-design-studio` (commercial theme, `Marina@2026`), `expired-demo` (inactive). **Change these passwords.**
* Section IDs for `hidden_sections` on the home page: `home-hero, home-trust, home-portfolio, home-showreel, home-services, home-process, home-why,
  home-testimonials, home-pricing, home-areas, home-faq, home-instagram, home-contact, home-map, home-cta`.
  Inner pages use `<page>-hero`, `<page>-intro`, `<page>-gallery`, `<page>-faq`, `<page>-cta` (the admin editor shows every ID).
* `visible_pages` limits which pages appear in menus/listings (e.g. show 8 of 73 pages for a demo). Customers can also change this in the admin.

The central fallback configuration (business-detail placeholders, quotas, media sizes, fonts, form endpoint) is `assets/js/site-config.js`.

## 3. Admin dashboard (`/admin/`)

Customers sign in with their customer ID and password (hash stored in the `admin_password_sha256` column; create one at `/admin/password.html`).

| Feature | Where |
|---|---|
| Elementor-style visual editing: click any text on any page and type; “Change image” on every photo; mobile / tablet / desktop preview | Visual editor |
| Hide / show any section; **Undo / Redo up to 3 steps per section** | Toolbar on each section, and the side list |
| Phone, WhatsApp, email, address, map, social pages, highlights, prices, videos | Business details |
| Colours (6) and fonts (18 Google Fonts), 5 presets | Theme & fonts |
| Which pages appear in the menu | Menu & pages |
| 200 images / 30 videos / 1 GB per customer (override per row: `quota_images`, `quota_videos`, `quota_mb`) | Media library |
| Size checks with fix instructions + “Fix automatically” (centre-crop into all 3 device sizes) | Media library / image picker |
| Draft is saved in the browser; **Publish** writes to GitHub | Publish |

**How publishing works (important).** GitHub Pages has no server, so “Publish” commits `data/content/<customer>.json` and uploaded media
(`assets/uploads/<customer>/…`) through the GitHub API using a **fine-grained personal access token** (Repository access: only this repo;
Permissions: Contents → Read and write). The token is typed into the dashboard and kept only for that browser tab.

* Anyone holding a token for a repository can change **every** customer in that repository. So:
  **demo phase:** you (the owner) keep the token and publish for customers, or customers send you “Download draft (.json)” files;
  **paying customers:** give each customer their own repository (copy this folder, keep only their row), and give them a token for that repository only.
* The admin password only protects the editing screen; it is not a server-side secret. The token is what protects the live site.

## 4. Enquiry form

The form validates input and opens WhatsApp with the enquiry pre-filled – it does not pretend to send email. To also receive the enquiry by email,
create a free form at Formspree (or similar), put its URL in `formEndpoint` in `site-config.js`, and make sure its host is in the
`connect-src` part of the Content-Security-Policy meta tag (formspree.io is already allowed).

## 5. Images

* Source: Unsplash (Unsplash License – free for commercial use). Full list with original URLs and where each is used: `data/image-manifest.json` and `IMAGE-CREDITS.md`.
* No pooja-unit, fire-safety or glazing-specific photos were available; the closest matches are used and flagged in the manifest’s `note` field. Replace them with real project photos.
* All images use `loading="eager"`, explicit `width`/`height`, and `<picture>` sources: ≥1024 px desktop, 600–1023 px tablet, <600 px mobile.

## 6. Content integrity

Stats, prices and project case studies are **demo values** stored in the sheet/admin – replace them with real figures. Testimonials are clearly marked
“Sample review – replace”. Legal pages are templates, not legal advice. No awards or “best/number one” claims are made.

## 7. File structure

```
index.html, 404.html, robots.txt, sitemap.xml, .nojekyll, README.md, IMAGE-CREDITS.md, SECURITY-CHECKLIST.md, QA-REPORT.md
about/ home-interior/(15) office-interior/(14) commercial-interior/(14) projects/(6) portfolio/(7) gallery/ process/ testimonials/
faq/ pricing/ contact/ privacy-policy/ terms-and-conditions/ cookie-policy/ disclaimer/ refund-policy/ sitemap/ admin/
assets/css  styles.css responsive.css fonts.css admin.css
assets/js   site-config.js guard.js xlsx-lite.js tenant.js navigation.js gallery.js main.js editor-bridge.js admin.js password.js
assets/images (252 webp) assets/fonts assets/img (icons, patterns, logo) assets/uploads (admin uploads)
data/ tenants.xlsx tenants.json services.json image-manifest.json pages.json content/<customer>.json
tools/ set-domain.py xlsx-to-json.py
```
