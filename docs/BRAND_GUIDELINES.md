# ProPDF Brand Guidelines

Shareable version (editable doc): https://claude.ai/artifact/E5KRCMVJmyAvSepbT6SQ4K — this file is the copy kept with the code. Last updated 9 Dec 2026 (v17.0).

## Brand at a glance

ProPDF is a free, private PDF toolkit from Kothari Jain & Associates, Chartered Accountants: every tool runs inside the user's browser and no file is ever uploaded. The brand should feel like a modern software product (clean, fast, confident) that carries the trust of a CA firm.

| Element | Definition |
| --- | --- |
| Product name | ProPDF (one word, capital P, capital PDF; never "Pro PDF" or "PROPDF") |
| Owner and sign-off | Kothari Jain & Associates, Chartered Accountants. Prepared by CA Shubham Kothari · +91 90963 16155 · info.kotharijain@gmail.com |
| Audience | Chartered Accountants, advocates, consultants, SMEs and their staff in India |
| Promise | Every PDF tool your office needs. Nothing leaves your computer. |
| Proof points | Works offline · Files never uploaded · DPDP-aligned · Free |
| Personality | Modern, precise, trustworthy, helpful. Never flashy, never salesy |
| Live site | https://getpropdf.github.io/ProPDF/ |

ProPDF is the product brand; the firm is the endorsing brand. ProPDF leads on screen, and the firm identity appears in the header chip and footer of every page.

## Logo

The ProPDF mark is a white document with a folded corner and a bold blue "P", on a blue-to-indigo rounded square, with a small saffron bar as the signature detail. Master file: `assets/img/propdf-mark.svg`.

| Version | Use | Construction |
| --- | --- | --- |
| Mark | App icon, favicon, social avatar, header | Rounded square, corner radius 25% of width; gradient #2563EB → #4338CA |
| Wordmark | Next to the mark | "Pro" in text colour, "PDF" in Pro Blue; Plus Jakarta Sans ExtraBold, letter-spacing −2.5% |
| Horizontal lockup | Header, documents, presentations | Mark + wordmark, gap = 28% of mark width; sub-line "by Kothari Jain & Associates" |
| Firm lockup | Footer, letters, reports | Official CA India logo + "Kothari Jain & Associates / Chartered Accountants", then "Prepared by CA Shubham Kothari", phone and email |

- Clear space: one quarter of the mark's width on every side.
- Minimum size: 24 px on screen (16 px favicons only); 8 mm in print.
- Backgrounds: full-colour mark on white, light grey or navy; on photos, on a solid panel.
- Never recolour, stretch, rotate, add shadows/outlines, move the "P" outside the document, or change the saffron bar.

### CA India logo

The CA India logo belongs to ICAI and is used only as the firm's identity, never as part of the ProPDF logo.

- Use the official new CA India logo file exactly as issued (original colours and proportions, white background).
- Place it only beside the firm name (header chip and footer); never beside a tool, a feature claim or the ProPDF mark alone.
- Same height as the firm-name block beside it; never larger than the ProPDF mark on the same screen.
- Do not crop, recolour, animate, outline or combine it with other graphics.
- Check each new public use against ICAI's current CA logo and advertisement guidelines.
- File: `assets/img/ca-india-logo.png` (official file supplied by the firm, scaled to 192 px high, proportions unchanged).
- The site does not show the firm registration number (FRN); firm details on the site are limited to name, "Chartered Accountants", CA Shubham Kothari, phone and email.

## Colour ("Pro Blue")

About 70% neutrals, 20% blue, 10% accents.

| Role | Name | Light | Dark | Use |
| --- | --- | --- | --- | --- |
| Primary | Pro Blue | #1D4ED8 | #7AA2FF | Buttons, links, active states, wordmark "PDF" |
| Gradient | Blue → Indigo | #2563EB → #4338CA | #3B6CF6 → #5B4FE0 | Logo mark, progress bars only |
| Hero | Pro Navy | #0B1638 | #0B1638 | Home banner, dark panels |
| Accent | Saffron | #F97316 | #FDBA74 | Logo bar, rare highlights; never body text |
| Success / trust | India Green | #15803D | #4ADE80 | Success messages, "DPDP-aligned" |
| Error | Red | #DC2626 | #F87171 | Errors, destructive actions |
| Text | Ink | #0F1A33 | #E8EDF8 | Headings and body |
| Secondary text | Slate | #536078 | #9AA8C5 | Descriptions, labels |
| Page | Mist | #F5F7FC | #070C1A | Page background |
| Surface | White | #FFFFFF | #0F182D | Cards, panels, header |
| Border | Line | #E2E7F1 | #22304F | Card and input borders |

Tool-group tones (icon / tile background, light mode): Convert to PDF blue #2563EB / #E8F0FF · Convert from PDF indigo #4F46E5 / #EEEDFF · Organize teal #0F8A82 / #E2F6F4 · Optimize & Secure saffron #C2410C / #FFF0E4 · OCR & Data violet #7C3AED / #F2EBFF · Review & Compare green #15803D / #E5F6EA · Image Tools pink #BE185D / #FDE8F1. Dark values are in `assets/css/styles.css`.

Rules: body text ≥ 4.5:1 contrast (Slate on White 6.3:1, Ink on Mist 16:1); one primary button per screen; the tricolour (#FF9933 / white / #138808) only as the 3 px footer hairline; dark mode is its own palette, never auto-inverted.

## Typography

Plus Jakarta Sans (SIL OFL) for everything, bundled in `lib/fonts/`. Fallback: Segoe UI, Roboto, system-ui, Arial.

| Style | Size / line height | Weight | Letter-spacing | Use |
| --- | --- | --- | --- | --- |
| Display | 34 px / 1.12 (25 px phone) | 800 | −1 px | Home banner headline |
| Page title | 26 px / 1.2 (22 px phone) | 800 | −0.6 px | Tool names, page headings |
| Section | 15 px / 1.4 | 700 | −0.1 px | Group titles |
| Card title | 15 px / 1.3 | 700 | −0.2 px | Tool cards |
| Body | 15 px / 1.55 | 400–500 | 0 | Descriptions, help |
| Small | 13.5 px / 1.45 | 500–600 | 0 | Card descriptions, footer |
| Label | 13 px | 700 | 0 | Form labels, badges |
| Code | 13 px | 400 | 0 | ui-monospace / Consolas |

Sentence case everywhere; nothing below 12 px; emphasis by weight; print/Word: Plus Jakarta Sans if installed, else Calibri.

## Icons, layout and components

Lucide outline icons (ISC), 24 px grid, 1.9 px stroke, in group-tone tiles. No emoji in the interface.

| Component | Specification |
| --- | --- |
| Spacing | 4 · 8 · 12 · 16 · 24 · 32 · 40 px |
| Radius | Buttons/inputs 10–11 px · cards 14 · panels 16 · hero 20 · pills round |
| Shadows | Soft and low; cards lift 2 px on hover. No glows or glass blur |
| Icon tile | 42 px, 11 px radius, 21 px icon (36 px compact) |
| Tool card | Tile + title + one-line description; whole card is a link; optional badge top-right |
| Primary button | Pro Blue, white bold label, min 44 px high; one per screen |
| Secondary button | White, 1 px border; blue on hover |
| Inputs | Min 42 px, visible label, 4 px blue focus ring |
| Focus | 2.5 px blue outline on keyboard focus |
| Header | 68 px sticky: lockup · search · firm chip · theme toggle |
| Layout | Max 1440 px; 252 px sidebar desktop; slide-in menu on phones |

Touch targets ≥ 44 × 44 px; motion 150–250 ms and respects reduced-motion; phones show two compact cards per row.

## Voice and messaging

Plain, specific, calm — a capable colleague. Approved tagline: *Every PDF tool your office needs. Nothing leaves your computer.* Short: *Free, private PDF tools.* Sign-off: *Prepared by Kothari Jain & Associates, Chartered Accountants.*

Avoid: best, No. 1, guaranteed, 100% accurate, AI magic, cheapest, certified, comparisons naming other firms or products.

Professional-conduct guardrails: describe the tool, never solicit professional work (no "hire us", fees, client counts or testimonials); firm details stay factual (name, CA Shubham Kothari, phone, email — no FRN on the site); say "DPDP-aligned", never "DPDP-compliant/certified"; only accuracy claims the tool can show.

## Do's, don'ts and new tools

| Do | Don't |
| --- | --- |
| Lead with ProPDF; sign off with the firm | Make the firm logo bigger than the product mark |
| Pro Blue for the one main action | Saffron or green buttons |
| Lucide outline icons in tone tiles | Emoji, filled icons, clip-art |
| Calm white surfaces, one accent | Gradients on every card, glows, glass blur |
| Plain descriptions of what tools do | "Best", "100% accurate", "certified" |
| Test light, dark and 390 px phone | Anything that scrolls sideways on a phone |

Adding a tool: name it "Verb + object" with a description under 60 characters; put it in an existing group; add a Lucide icon under its id in the `ICONS` map in `assets/js/app.js`; use the standard drop zone, fields and one primary button; check light, dark and 390 px; run `python3 tools/build.py`.
