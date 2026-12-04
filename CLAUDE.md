# ProPDF — working notes for Claude

ProPDF is a zero-install, browser-only PDF suite by Kothari Jain & Associates (CA Shubham Kothari).
Live site: https://getpropdf.github.io/ProPDF/ (GitHub Pages, served from `main`, repo root).
**This GitHub repo is the only source of truth** — there is no longer a desktop copy. All work happens
from Claude web chat: clone → branch/commit → test → push to `main` (Pages redeploys in ~1 min).

## Layout (do not move files — paths are hard-coded)
| Path | What it is |
|---|---|
| `index.html` | Redirect to `ProPDF.html` (keeps query string) |
| `ProPDF.html` | The app. Inline core + `<script>` tags at the end for `assets/js/xtract.js`, `overlay.js`, `bgremove.js`, `engine.js` (in that order) |
| `assets/js/app.js`, `tools.js`, `loader.js`, `assets/css/styles.css` | Source copies of the core app/tool registry/loader/styles |
| `assets/js/xtract.js` | PDF → Excel engine (authoritative; logical-row reconstruction, statements, two-sided blocks, OOXML writer) |
| `assets/js/overlay.js` | "Sign / Stamp / Overlay" multi-element editor |
| `assets/js/bgremove.js` | "Remove Background" (Image Tools): ink mode + RMBG-1.4 photo mode |
| `assets/js/engine.js` | Bridge to the optional local Python engine |
| `lib/` | Vendored libraries, loaded as `lib/...` with CDN fallback: pdf-lib, pdf.js(+worker), jszip, xlsx, tesseract |
| `lib/ort/`, `lib/rmbg/` | onnxruntime-web 1.31.1 wasm + RMBG-1.4 model split in 5 parts (each <25 MB for GitHub) |
| `engine/` | Optional Python "Power Pack" server (older v14 Excel logic; not ported) + `tests/` |
| `server.py`, `Start ProPDF.bat` | Local static server for offline/office use |
| `version.json` | Update-check feed read by the app |
| `docs/` | Architecture, deploy, testing, user manual, roadmap, etc. |

Library files belong **only** in `lib/` — never copy them to the repo root.

## Rules when changing the app
1. **Version bump:** `App.VERSION` in `ProPDF.html` **and** `assets/js/app.js` must equal `version.json` → `"version"`. Add a CHANGELOG.md entry.
2. Everything runs locally in the browser — no uploads, no telemetry, no fake/placeholder tools.
3. Keep every file < 25 MB (GitHub web limit) and < 100 MB (hard limit).
4. This repo is **public**: never commit client PDFs, statements, signatures/stamps or converted outputs.
5. `.bat` files must keep Windows CRLF line endings.
6. The user benchmarks against PDF24 / iLovePDF / remove.bg using real files — record-level tests are not
   enough, eyeball real output too. PDF24 is proprietary: compare outputs, never decompile.

## Testing (sandbox)
```bash
cd /tmp && npm i pdfjs-dist@3.11.174 jszip jsdom pdf-lib      # browser-engine tests in Node
python3 engine/tests/make_multiline_corpus.py                 # 9 synthetic doc types with ground truth → /tmp/ml
python3 engine/tests/make_corpus.py && python3 engine/tests/run_tests.py   # Python engine tests
# Real-browser: npm i @sparticuz/chromium@131 puppeteer-core@23, serve repo root with a static server
```
The earlier JS harnesses (ml_eval.js, regress.js, ui_e2e.js, ovui.js, rb_e2e.js) lived only in a
scratch folder and must be re-created when needed. Real benchmark files (Axis bank statement, CAMS/JSP
MF statement, KJA stamp, signature) are private — ask the user to attach them in chat; do not commit them.
Sandbox quirks: write big files via bash heredoc; keep single bash commands short (~45 s).
