"""Run once after you know your GitHub Pages address.
Usage:  python tools/set-domain.py https://yourname.github.io/your-repo/
Updates canonical/OG URLs, sitemap.xml, robots.txt, 404 base path and allowedHosts."""
import os, sys, re
from urllib.parse import urlparse
OLD = "https://your-username.github.io/your-repo/"
new = sys.argv[1].rstrip("/") + "/"
u = urlparse(new)
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
n = 0
for dp, _, fs in os.walk(root):
    if "/.git" in dp: continue
    for f in fs:
        if not f.endswith((".html", ".xml", ".txt")): continue
        p = os.path.join(dp, f); s = open(p, encoding="utf-8").read()
        t = s.replace(OLD, new).replace('<base href="/your-repo/">', '<base href="%s">' % (u.path or "/"))
        if t != s: open(p, "w", encoding="utf-8").write(t); n += 1
cfg = os.path.join(root, "assets/js/site-config.js"); s = open(cfg, encoding="utf-8").read()
s = s.replace('allowedHosts: ["your-username.github.io"]', 'allowedHosts: ["%s"]' % u.hostname)
open(cfg, "w", encoding="utf-8").write(s)
print("Updated", n, "files. allowedHosts =", u.hostname)
