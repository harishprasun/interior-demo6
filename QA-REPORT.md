# QA report – 20 Dec 2026

Tested in Google Chrome 158 (headless) against a local copy served under a sub-folder (`/your-repo/`), exactly as on GitHub Pages.

## Static checks (all 76 HTML files) – 0 errors
- Every internal link, CSS, JS, image, srcset and lightbox file exists
- No `loading="lazy"`; every image has `alt`, `width` and `height`; no external image domains
- One `<h1>` per page, no skipped heading levels
- Unique `<title>` and meta description on all 73 indexable pages
- All JSON-LD (LocalBusiness/ProfessionalService, BreadcrumbList, FAQPage only where FAQs are visible) parses
- Content-Security-Policy on every page; no inline scripts or inline event handlers

## Responsive – PASS
73 pages × 14 widths (320, 360, 375, 390, 393, 414, 430, 768, 820, 1024, 1280, 1366, 1440, 1920): **no horizontal overflow**.

## Behaviour – 18/18 PASS
Mobile drawer (open, scroll lock, focus, accordion, Escape, scroll restore, link navigation) · desktop mega menu (keyboard, arrows, Escape, outside click, stays on screen) ·
portfolio filter · lightbox (keyboard, swipe, full-size image) · unique customer URL (name, phone, WhatsApp, theme colour, fonts, hidden section, 12-page menu, JSON-LD, persists across pages) ·
inactive customer · malformed `?c=` · XSS payloads · unauthorised domain shows blank page · right-click/Ctrl+S blocked · form validation.

## Admin dashboard – 25/25 PASS
Login (wrong/right password) · visual editor in edit mode · inline text editing saved to draft · per-section undo limited to 3 steps · redo · hide section ·
business details reach preview · unsafe link refused · theme preset and font change · menu limited to chosen pages · quota display (200/30/1 GB) ·
undersized photo guidance + auto-fix into 3 crops · wrong-shape mobile photo flagged · image picker swaps photo in preview · publish validation · no script errors ·
`?edit=1` without login does nothing.

## Not tested here
- Live publishing to GitHub (needs your repository and token) – test once after you upload.
- Embedded Google Maps and YouTube (blocked in the test sandbox); the iframes and URLs are generated correctly.
- Real iPhone/Android hardware (emulated viewports were used).
