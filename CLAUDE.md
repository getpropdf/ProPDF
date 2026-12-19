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
| `assets/js/app.js`, `tools.js`, `loader.js`, `assets/css/styles.css` | **Sources** of the inline parts of ProPDF.html — edit these, then run `python3 tools/build.py` (CI-style check: `--check`). Never hand-edit the inline copies |
| `assets/js/app.js` | UI shell: hash routing (`#/tool-id`), sidebar/home/tool page, search, Lucide `ICONS` map + group tones |
| `assets/img/` | `propdf-mark.svg` (logo), `ca-india-logo.png` (official CA logo — supplied by the firm; header/footer hide it if absent) |
| `lib/fonts/` | Plus Jakarta Sans (OFL), vendored so the app works offline |
| `docs/BRAND_GUIDELINES.md` | Brand system: colours, type, logo + CA-logo rules, voice. Follow it for any UI change |
| `assets/js/xtract.js` | PDF → Excel engine v18 "faithful layout": any PDF (text or OCR) → tables, columns, rows, formatting, checks, OOXML writer |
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
1. **Version bump:** `App.VERSION` in `assets/js/app.js` must equal `version.json` → `"version"`. Add a CHANGELOG.md entry at the top (`## vX.Y — Title (Month Year)`, plain-language bullets) — the in-app "What's new" page is generated from it by `tools/build.py`, so always run the build after editing CHANGELOG.md. Never hand-edit the `@@CHANGELOG` block in app.js.
2. Everything runs locally in the browser — no uploads, no telemetry, no fake/placeholder tools.
3. Keep every file < 25 MB (GitHub web limit) and < 100 MB (hard limit).
4. This repo is **public**: never commit client PDFs, statements, signatures/stamps or converted outputs.
5. `.bat` files must keep Windows CRLF line endings.
6. UI: keep legacy CSS variable names (`--glass`, `--glass-2`, `--glass-brd`, `--grad`, `--brand`…) — tool scripts use them inline. The overlay tool already uses class `.ic`; app icons use `.svg-ic`.
7. Before shipping any UI change, run the before/after tool harness (every tool with sample files, compare downloads/results) — see Testing.
8. The user benchmarks against PDF24 / iLovePDF / remove.bg using real files — record-level tests are not
   enough, eyeball real output too. PDF24 is proprietary: compare outputs, never decompile.

## Testing (sandbox)
```bash
cd /tmp && npm i pdfjs-dist@3.11.174 jszip jsdom pdf-lib      # browser-engine tests in Node
python3 engine/tests/make_multiline_corpus.py                 # 9 synthetic doc types with ground truth → /tmp/ml
python3 engine/tests/make_corpus.py && python3 engine/tests/run_tests.py   # Python engine tests
# Real-browser: npm i @sparticuz/chromium@131 puppeteer-core@23, serve repo root with a static server
```
PDF → Excel (v18 engine): the synthetic corpus, browser converter, scorer and UI test live in
`engine/tests/xtract/` (see its README). Re-run all of it after any change to `assets/js/xtract.js`:
the bar is that every text PDF scores 100% and every number on the scans is read correctly.
Tool regression harness (v17 redesign): serve old and new checkouts on two ports, generate sample files
(3-page text PDF, 2-page PDF, PNG stamp, CSV) and, per tool with a fresh page load, upload files, click the
first primary `.btn`, and record downloads (hook `HTMLAnchorElement.prototype.click`), `.result` text and page
errors; diff the two runs. OCR/Redact-OCR need the tesseract CDN, which the sandbox blocks — compare how far they get.
The earlier JS harnesses (ml_eval.js, regress.js, ui_e2e.js, ovui.js, rb_e2e.js) lived only in a
scratch folder and must be re-created when needed. Real benchmark files (Axis bank statement, CAMS/JSP
MF statement, KJA stamp, signature) are private — ask the user to attach them in chat; do not commit them.
Sandbox quirks: write big files via bash heredoc; keep single bash commands short (~45 s).
