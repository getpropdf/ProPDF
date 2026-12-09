#!/usr/bin/env python3
"""Inline the source files into ProPDF.html so the app stays a single double-clickable file.

Edit these, then run `python3 tools/build.py`:
  assets/css/styles.css  -> the <style> block
  assets/js/loader.js    -> inline <script> #1
  assets/js/app.js       -> inline <script> #2
  assets/js/tools.js     -> inline <script> #3
xtract.js / overlay.js / bgremove.js / engine.js stay external (<script src>).
Run with --check to verify ProPDF.html is already in sync (exit 1 if not).
"""
import sys, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
html_p = root / "ProPDF.html"
read = lambda p: (root / p).read_text(encoding="utf-8").replace("\r\n", "\n")
html = html_p.read_text(encoding="utf-8").replace("\r\n", "\n")
lines = html.split("\n")

def block(open_tag, close_tag, nth):
    found = 0
    for i, l in enumerate(lines):
        if l.strip() == open_tag:
            if found == nth:
                j = next(k for k in range(i + 1, len(lines)) if lines[k].strip() == close_tag)
                return i, j
            found += 1
    raise SystemExit(f"build: could not find {open_tag} #{nth + 1}")

parts = [("<style>", "</style>", 0, "assets/css/styles.css"),
         ("<script>", "</script>", 0, "assets/js/loader.js"),
         ("<script>", "</script>", 1, "assets/js/app.js"),
         ("<script>", "</script>", 2, "assets/js/tools.js")]
# replace from the bottom up so earlier indices stay valid
spans = sorted(((block(o, c, n), src) for o, c, n, src in parts), key=lambda x: -x[0][0])
for (i, j), src in spans:
    body = read(src).rstrip("\n").split("\n")
    lines[i + 1:j] = body
out = "\n".join(lines)
if "--check" in sys.argv:
    ok = out == html
    print("ProPDF.html is in sync" if ok else "ProPDF.html is OUT OF SYNC — run tools/build.py")
    sys.exit(0 if ok else 1)
html_p.write_text(out, encoding="utf-8", newline="\n")
print("ProPDF.html rebuilt")
