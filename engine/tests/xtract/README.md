# PDF → Excel test kit

Checks the browser engine (`assets/js/xtract.js`) against PDFs with known contents. Every
document here is synthetic: no client data. Real benchmark files stay private and are never
committed.

## 1. Make the corpus

```bash
pip install reportlab pypdf pillow --break-system-packages   # pdftoppm (poppler) is used for the scans
python3 make_corpus.py /tmp/corp          # round 1: ledgers, Tally, bank statements, invoice, lists, P&L, …
python3 make_corpus.py /tmp/corp round2   # round 2: DOS-style report, rotated page, Dr/Cr, boxed cells, …
```

Each `name.pdf` gets a `name.pdf.json` with the expected rows and text. `*_scan*.pdf` are
rasterised copies with noise, JPEG artefacts and a slight skew, so they go through OCR.
Note: `rotated_page.pdf` is generated upside down by the script. Rebuild it by hand with pypdf:
rotate the content 90°, translate it, and set `/Rotate 90`, so that it displays upright.

## 2. Convert in a real browser

```bash
cd /tmp && npm i @sparticuz/chromium@131 puppeteer-core@23
cd <repo> && python3 -m http.server 8765 &
NODE_PATH=/tmp/node_modules node engine/tests/xtract/convert_in_browser.js /tmp/corp/out.json /tmp/corp/*.pdf
```

OCR needs tesseract's worker, core and `eng.traineddata.gz` served locally (the sandbox blocks
the CDN). Put them in `<repo>/_t/` (`worker.min.js`, `core/`, `lang/`); add `_t/` to
`.git/info/exclude` so it is never committed. The script points `ProPDFXtract.ocrConfig` at those
files.

## 3. Score

```bash
python3 engine/tests/xtract/score.py /tmp/corp/out.json        # rows / cells / text per document (-v for details)
python3 engine/tests/xtract/numacc.py /tmp/corp/out.json       # every expected number found on the scans?
```

Bar at v18.0:
- All 24 text PDFs score 100% on rows and cells.
- Every number on all 9 scans is read correctly.
- Overall: 742/777 rows exact, 99.0% of cells. The remaining misses are OCR spelling slips in
  text cells.

## 4. Through the real UI

```bash
OUT=/tmp/ui NODE_PATH=/tmp/node_modules node engine/tests/xtract/ui_test.js file1.pdf file2.pdf
```

The script uploads each file on the PDF → Excel page, clicks Convert, saves the downloaded
`.xlsx` and a screenshot, and prints the result message and any page errors.
