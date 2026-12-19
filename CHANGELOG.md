# Changelog

All notable changes to ProPDF, newest first. The in-app "What's new" page is generated from
this file by `tools/build.py` — add each release here, newest at the top, as `## vX.Y — Title (Month Year)`.

## v18.0 — PDF to Excel, rebuilt for any PDF (December 2026)

The PDF → Excel tool has been rebuilt from scratch. It no longer assumes every PDF is a
bank statement: it reads the page the way you see it and copies it into Excel as it looks.

**Works on any kind of PDF**
- Ledgers (including two-sided Debit / Credit ledgers), Tally and other accounting reports,
  bank statements, invoices, trial balances, balance sheets, P&L accounts, lists of names,
  plain-text pages, and old printer-style reports made of dashes.
- Finds the table, its columns and its rows on its own — from ruled lines where they exist,
  otherwise from the gaps between columns. Narrow columns and columns nested inside each
  other (as in a trial balance) are kept apart.
- Headings, report titles, addresses and notes above or below the table are kept in their
  place; centred titles stay centred across the table.
- Long entries that wrap onto two or three lines stay in one row. Tables that run over many
  pages become one continuous sheet, without the repeated page headers and page numbers
  (or choose one sheet per page).

**Looks like the PDF**
- Bold and italic text, borders (thin, thick and double underlines under totals), shading,
  alignment, column widths and wrapped text are copied across.
- Amounts become real numbers in the same style as the PDF — Indian (1,25,000.00) or
  international (125,000.00), with Dr / Cr, brackets or minus signs. Dates become real Excel
  dates in the same format. Codes with leading zeros stay as typed.

**Checks the numbers for you**
- Column totals are checked, and a total that adds up is written as a live SUM formula.
- Running balances in statements and ledgers are checked row by row.
- Anything that doesn't add up is highlighted, and a "Conversion Info" sheet lists what was
  found and any cells worth a second look.

**Scanned PDFs**
- Scanned pages are read with OCR automatically. Every number is read a second time with a
  numbers-only reader and the two readings are compared; common misreads (such as "Jrnl"
  read as "Irnl") are corrected and flagged.

Tested on more than 30 different PDF layouts, text and scanned (including a 40-page,
1,900-row statement that converts in about a second), with every cell compared against the
original. All other tools were re-tested and work as before.

## v17.0 — New brand & redesign (December 2026)

A complete visual overhaul under the **Kothari Jain & Associates** brand. Every tool
works exactly as before — all 22 browser tools were run before and after the change
with the same files and produced the same results.

**Look & feel**
- New ProPDF logo, "Pro Blue" colour system (echoing the CA India blue, with a saffron
  accent and a tricolour hairline in the footer) and the Plus Jakarta Sans typeface,
  bundled with the app so it works offline.
- Emoji replaced by one consistent outline icon set, colour-coded by tool group.
- Cleaner, flatter cards and panels; refined light and dark themes (dark follows your
  system setting on first visit).
- Firm identity in the header and footer: the official CA India logo with Kothari Jain &
  Associates, Chartered Accountants; prepared by CA Shubham Kothari, with phone and email.

**Easier to use**
- Every tool has its own link (e.g. `…/ProPDF.html#/pdf2excel`) — the browser and phone
  Back button now return to the tool list instead of leaving the site, and you can share
  a direct link to one tool.
- Phones: no more sideways scrolling; a ☰ menu opens the full tool list; two compact
  cards per row; a shorter banner.
- New "Popular" row (PDF → Excel, Merge, Compress, Sign/Stamp, Split, Remove Background).
- Smarter search: finds tools by what you want to do ("bank statement", "signature",
  "reduce size"); press `/` to search and Enter to open the first match.
- Keyboard and screen-reader friendly: every tool card and menu item can be reached with
  Tab, with a visible focus ring; "Skip to tools" link; labelled buttons.
- The "Power Pack" badge now appears only when the optional local engine is running.

## v16.0 — Remove Background (December 2026)

New tool under **Image Tools → Remove Background**: make a transparent PNG of a
stamp, signature, logo or photo — processed entirely on your computer.

**Stamps & signatures (and any ink on paper)** — built specifically so the
result works as an overlay on documents:
- Paper becomes **100% transparent** (verified on your stamp and signature:
  0.00% of paper pixels left), so the document text shows through everywhere
  except under the ink.
- Ink keeps its **true colour and full strength** — no washed-out, half-
  transparent strokes. The paper colour is measured locally, so yellowed paper,
  shadows and uneven phone lighting are handled.
- **Crisp at any size**: small scans are upscaled (your 152 px stamp → 1216 px)
  and every edge is placed where the ink falls to half its strength, so stroke
  thickness matches the original.
- Clean colour: the distinct inks are detected (e.g. a red stamp with a blue
  signature over it) and JPEG colour noise is removed without recolouring a
  second ink. Hairline pen strokes are detected and kept dark and slim.
- Options: ink strength, edge softness, natural / exact / single colour (with
  presets), intensity, output size (auto HD, 1×–8×).

**Photos (people, objects)** — a local AI model (BRIA RMBG-1.4) runs in your
browser; the mask is refined against the full-resolution photo and background
colour is removed from edges, so hair and fur have no halo. The model (44 MB,
in five parts) and its runtime ship inside ProPDF's `lib` folder: first use
loads them once, after that they're cached. Model licence: free for
non-commercial use (see `lib/rmbg/README.md`).

**Fine-tune**: Auto-detects stamp/signature vs photo (switchable); click the
original to pick the paper / background colour; **Pick background colour**
mode for plain-backdrop product shots; **Keep / Erase brush** with size;
preview on transparent / white / dark / **on a document**; Download PNG or
**Use in Sign / Stamp** (drops it straight into that editor's library).

**Verified in real Chrome**: tool opens, auto-detects, processes, brushes,
single-colour, send-to-Sign/Stamp, pick mode and photo AI (loaded from ProPDF's
own files) all work; all 22 tools open without errors. `server.py` now sets
correct file types for the AI runtime on Windows.

## v15.0 — Sign/Stamp editor + PDF→Excel for any document (October 2026)

### New: Sign / Stamp / Overlay editor (replaces the single-overlay tool)
- Add **any number** of stamps, signatures, logos, letterheads (PNG/JPG/PDF) and
  text boxes — e.g. one firm stamp plus two partner signatures — on **any pages**.
- Every element is independent: drag to move, corner handles to resize, top
  handle to rotate (Shift = 15° steps), opacity, delete.
- Layers panel per page: reorder front/back,
  duplicate, rename, delete.
- **Copy / Paste** between pages (Ctrl+C / Ctrl+V), Duplicate (Ctrl+D),
  **Copy to pages…** (all / other / odd / even / specific pages), and
  "copy everything on this page" for whole-page sign-offs.
- Library of everything you've added — click to place again on any page.
- "Remove white background" for scanned stamps; text boxes with size, colour,
  bold/italic, alignment (double-click to edit).
- Undo / Redo (Ctrl+Z / Ctrl+Y), arrow-key nudging, PageUp/PageDown.
- Exact placement in the saved PDF on portrait, landscape, rotated and cropped
  pages (verified); also fixes the old tool saving rotation in the wrong direction.

### PDF → Excel: works for any document, not just bank statements
- **Multi-line entries stay in ONE cell.** A description that wraps over 2–3
  printed lines becomes one cell, and the next entry starts a new row — for
  statements, ledgers, P&L, Balance Sheets, broker reports, 26AS, invoices.
- Reads the table's own **borders** from the PDF: text between two horizontal
  rules is one cell; vertical rules give exact columns.
- Borderless tables: a line is joined to the entry above only if it is a true
  word-wrap (its first word could not have fitted on the previous line), ends
  in a joiner, or starts lowercase — short headings like "To Interest to
  Partners" stay as their own rows. Amounts on the first or last line both work.
- **Two-sided accounts** (P&L A/c, Appropriation A/c, Balance Sheet, Income &
  Expenditure, Receipts & Payments) are split into Dr | Cr, each side merged
  independently, then laid side by side; several accounts on one page are
  handled separately.
- Wrapped dates ("01-APR-" / "2025") are rejoined; left-aligned headers over
  right-aligned amounts land in the right column; stacked headers read
  top-to-bottom ("TDS Amount").
- Bank statements: record boundaries now use the largest vertical gap between
  dated lines (works whether narration sits above or below the date).

### Verified
New multi-line test set (9 document types: fully-ruled and horizontal-rule
statements with 3–4 line narrations, T-format P&L, P&L + Appropriation on one
page, Balance Sheet, ledger, broker capital-gains, Form 26AS-style, invoice):
**9/9 exact, every entry in consecutive rows**. Regression: real Axis statement
428/428 with totals to the paisa and 100% balance continuity; real MF statement
comes out as a clean 10-column table; synthetic statements unchanged. 120-page statement
analysed in ~5 seconds in the browser. All tests run through the real UI.

## v14.0 — Clean tables for every document, not just statements (July 2026)

Tested against a real mutual-fund capital-gains statement (JSP Wealth /
CAMS-style). Earlier versions nailed
bank statements but dumped this into 2 messy columns; now it produces a
clean 10-column table — Date, Transaction Nature, Amount, Price,
Units, Balance Units, Stamp Duty, TDS Amount, STT, Total Amount — with every
value in the right cell.

**Rebuilt the generic-table path (any PDF, any layout):**
- Column detection now uses only genuinely tabular rows, so address blocks,
  titles and footers can't distort the column grid (the exact cause of the
  2-column mess).
- A rewritten scorer rewards clean, separated numeric/date columns and
  penalises "several numbers jammed in one cell", so the best split wins.
- Wrapped headers are stacked back together ("Balance"/"Units" -> "Balance
  Units"), and a merged Date+field column is split into two, matching how the
  original reads.
- Prose lines (titles, addresses, section names) are kept whole instead of
  being sliced across columns.
- Output is now a styled, bordered workbook with a real blue header row and
  Indian number formatting — both in the browser and the engine.

**Unchanged and re-verified:** all bank-statement handling. Real Axis statement
still 428/428 rows, totals exact, 100% balance-continuity; synthetic corpus
99.6/100; the browser pipeline passes the same tests end-to-end through real
pdf.js; page-load smoke test clean.

## v13.0 — Real-statement rebuild, tested on a real bank statement (July 2026)

Tested directly against a real 15-page Axis Bank statement (428 transactions).
Result on that file: 428/428
transactions, one clean row each, every total exact to the paisa, 100%
balance-continuity, zero rows flagged.

**Fixed (the "entry split across 2 rows" defect):** Axis-style statements
print the narration's first line ABOVE the dated line. Transactions are now
grouped by vertical position — every line attaches to its nearest dated
anchor line — so multi-line entries always land in ONE row, whether the
narration sits above (Axis) or below (HDFC-style) the date.

**Fixed:** the table header is now found anywhere in the document (real
statements have long account-info blocks first; detection previously only
scanned the top rows, which silently degraded output to generic mode).
Cheque numbers bleeding into the date column no longer destroy rows — a
leading date is recognised and the remainder moved to the Ref column.

**New (professional-grade neatness in the browser):** the web app now writes a
properly styled workbook — bordered table, blue header row, frozen header,
Indian number formatting, red-highlighted rows needing review — via its own
OOXML writer (SheetJS community edition cannot write styles). The account-
holder block from page 1 is preserved above the table, and original columns
that ProPDF doesn't recognise (e.g. Init/Br) are kept for fidelity.

**Verified:** browser logic passes the real-statement test end-to-end through
actual pdf.js extraction; the generated styled workbook opens cleanly and its
styles/values were programmatically inspected; full corpus regression
(ruled/borderless/scanned/rotated statements, trial balance) still ≥97.8/100,
mean 99.6/100; page-load smoke test with zero JS errors.

## v12.0 — Smart converter in the browser + web-ready (July 2026)

Driven by a real bank statement that converted badly in v11.0: the columns drifted from page 2 onward. Root cause found, fixed,
and regression-tested — and the whole flagship pipeline now also runs
**directly in the browser**, so the GitHub Pages link needs no installation.

**Fixed:** multi-page statements where later pages have no header row and a
Value-Date column is empty no longer misalign. Column geometry is now derived
from the WHOLE document, not per page. Header mapping is verified and repaired
using column content (dates/amounts/text), so merged or garbled header cells
can't scramble the output. Candidate extractions are judged by a strict
balance-continuity score that counts unreadable balances against the result —
the failure mode from the real statement can no longer win selection.

**New — browser smart converter (`assets/js/xtract.js`):** the PDF→Excel tool
in the web app now does whole-document column detection, bank-statement
reconstruction, Indian number/date parsing, balance-continuity validation, a
REVIEW column marking every suspicious row, and a Validation sheet — 100%
client-side, works from the GitHub link, file://, anywhere. Scanned PDFs
auto-OCR in the browser (Tesseract.js) with confidence reporting.

**Changed:** the optional local engine is now presented as the "Power Pack" —
its tool cards only appear when it is actually detected, so web visitors never
see tools that need an install. Everything shown on the website works as-is.

**Verified:** Python engine suite 99.6/100 mean; the browser pipeline passes
identical ground-truth tests (150-txn realistic statement, ruled multi-page,
borderless: all totals exact to the paisa, 100% continuity), including an
end-to-end test through real pdf.js extraction; full-page load smoke test on a
simulated GitHub Pages URL with zero JS errors.

## v11.0 — ProPDF Engine (July 2026)

The largest engineering iteration so far, benchmarked against the tool range
of leading PDF suites. Adds an optional **local** Python engine (127.0.0.1 only) that the
browser app auto-detects.

**Rebuilt:** PDF→Excel — document classification → multi-engine table
extraction (pdfplumber lines/text, PyMuPDF, ProPDF whitespace-stream) →
multi-page linking → bank-statement semantic reconstruction → balance-
continuity validation with a Validation sheet. Tested exact-to-the-paisa on
ruled, borderless and scanned statements. PDF→Word — real .docx (layout mode
via pdf2docx, editable mode via python-docx), auto-OCR, replaces the old
HTML-based .doc when the engine runs.

**New:** Word/Excel/PowerPoint→PDF (LibreOffice headless), Protect PDF
(AES-256), Repair PDF, Make Searchable PDF (OCR text layer + confidence),
Flatten PDF, Remove Metadata, Extract Images, Crop PDF, Page Size Converter,
Deskew & Auto-Rotate Scans, scan-aware Compress presets, engine status pill,
honest offline notices (no fake tools, ever).

**Testing:** ground-truth corpus + automated quality scoring
(`engine/tests/`). 18 tests, mean score ≈ 99/100; 120-page statement → 2,850
rows in ~42 s.

## v10.6 — PDF → Excel for any bank statement + password prompt
- **PDF → Excel** rebuilt to handle almost any statement layout — fully ruled
  grids, partly-ruled tables, and completely **borderless** statements. Columns
  are now detected **once across the whole document**, so every page lines up,
  and wrapped multi-line entries are merged into one transaction row using a
  **date anchor**. Verified across HDFC, ICICI, SBI, IDBI, Federal, South Indian
  Bank and Bank of Baroda statement formats.
- **Password-protected PDFs** now **prompt for the password** before any tool
  runs and are unlocked in memory — no more blank output. Applies to every tool
  (Excel, Word, Merge, Split, Rotate, Compress, Watermark, Page Numbers, Redact…).

## v10.5 — PDF → Excel: true grid extraction + sheet layout
- **PDF → Excel** now reads the table as a **true grid** — it detects both the
  **horizontal and vertical ruled lines** and places every word in its exact cell.
  Multi-line entries (e.g. wrapped bank-statement transactions) now stay in **one
  row on every page**. This fixes the bug where the first rows of pages 2, 3, …
  were dumped into a single column, and a stray extra column that shifted some
  pages out of alignment.
- New **Layout** option: export **one combined sheet** (default) or **one sheet
  per page**, like the major online converters.
- Repeated column headers on later pages are removed automatically in combined mode.

## v10.4 — Much better PDF → Excel
- **PDF → Excel** now detects the table's **ruled lines** for exact column splits,
  **groups multi-line rows** (e.g. bank-statement transactions) into a single row,
  and keeps amounts as numbers. Borderless tables fall back to smart whitespace
  detection. A major accuracy improvement on real statements.

## v10.3 — Fix: Redaction preview shows full pages
- **Redact** — the preview is now a single scrollable area that shows every page at
  full height. Scroll through all pages and draw redaction boxes anywhere.
  (Multi-page PDFs previously shrank each page to a thin strip.)

## v10.2 — Fix: Redaction page preview
- **Redact** — the page preview now shows each page at full size; multi-page PDFs
  previously collapsed to a thin strip. You can now see every page clearly and draw
  redaction boxes anywhere.
- Hardened the Compare visual-diff preview sizing.

## v10.1 — Fixes: Redaction detect & Interactive Overlay
- **Redact** — auto-detect now catches sensitive values split across text fragments
  (e.g. PAN, account numbers, emails) in iText / government PDFs; previously some
  were missed.
- **Overlay / Letterhead** — redesigned with on-screen handles: drag to move,
  corner to resize, top handle to rotate, with a live preview.

## v10 — Redaction, Overlay, Compare & OCR Workbench
- **Redact PDF** — auto-detects sensitive data (PAN, GSTIN, TAN, CIN, DIN, IFSC,
  Aadhaar, card / account numbers, emails, phones) and lets you draw redaction
  boxes by hand. Redacted pages are **permanently flattened** so hidden text can't
  be recovered; other pages keep their text. Works on scans via OCR; output is
  verified for no recoverable text.
- **Overlay / Letterhead** — stamp a letterhead, logo, signature or stamp
  (PDF/PNG/JPG) over chosen pages with position, size, rotation, opacity and a
  live preview.
- **Compare PDFs** — text differences (added / removed / changed) and visual
  pixel differences, with an exportable report; auto-OCR for scanned files.
- **OCR Workbench** — review and correct OCR text, validate PAN/GSTIN/Aadhaar/
  CIN/IFSC by checksum, and export to TXT, Word, Excel or a **searchable PDF**
  (image + invisible, selectable text layer).

## v9 — Compress to a target size
- **Compress PDF** can now hit a **target file size** — enter a limit in KB or MB
  (e.g. for GST / Income-Tax / MCA portals) and ProPDF automatically finds the best
  quality and resolution that stays under it.
- Reports the final size, and warns if the target isn't achievable without
  unreadable quality.

## v8 — Cleanup & Changelog
- Removed the non-working **Office → PDF** and **Password Protect** placeholders.
- Added an in-app **Changelog**.

## v7 — File previews
- **Page-thumbnail previews** of the attached file in every tool (Split / Extract,
  Merge, Rotate, Compress, Watermark, Page Numbers and all PDF → tools), each page
  numbered.
- Merge shows each file's pages grouped under its name, in the current order.
- Images → PDF previews the actual images before converting.

## v6 — Much better PDF → Excel tables
- Columns are now anchored to the table's **header row**, with each word placed by
  position — so Client ID, Client Name, quantities and ISIN stay in their own
  columns even when names are long.
- The table is automatically **separated** from the letterhead and signature text.
- Rows that wrapped to a second line are merged back; trailing rows detected via
  their numeric columns.
- Quantities saved as numbers; long IDs kept as text to avoid losing digits.

## v5 — Automatic OCR for scans
- **PDF → Excel** detects a scanned page (no text layer) and runs **OCR
  automatically** — no separate step.
- OCR reads word positions via TSV with confidence filtering; never produces a
  blank sheet.
- The same auto-OCR fallback added to **PDF → Text** and **PDF → Word**.
- Per-tool **OCR language** selector (English + Hindi, Marathi, Gujarati, Tamil,
  Telugu, Kannada, Bengali, Punjabi).

## v4 — One shareable file
- Repackaged the whole app into a **single self-contained `index.html`**.
- Fixed start-up / `file://` loading issues; added a cache-proof local launcher.

## v3 — Modern redesign
- New **Material + Glassmorphism** interface: frosted-glass panels, animated
  gradient background, refined dark / light themes and hover effects.

## v2 — Stability fix
- Fixed a critical bug where the tools failed to load, leaving buttons
  unresponsive.

## v1 — First release
- 100% local, DPDP-aligned PDF suite — no uploads, no cloud, no telemetry.
- Convert to PDF (Images, Text / CSV) and from PDF (JPG/PNG, Text, HTML, Word,
  Excel).
- Organize: Merge, Split / Extract, Rotate, Organize Pages.
- Optimize & Secure: Compress, Watermark, Page Numbers, Unlock.
- OCR (English + 10 Indian languages) and Smart Data Extract (PAN / GSTIN / TAN /
  CIN / DIN).
- Dark / light mode, drag-and-drop, search and full documentation.
