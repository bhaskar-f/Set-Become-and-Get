# File tools — Phase 1 build plan

Status: **Batch A shipped** (PR #42), **Batch B shipped** (PR #43), **Batch C shipped** (PR #44), **Batch D built** (7 Dec 2026, branch `tools-batch-d`).

## Fixes from using the app (21 Dec 2026)

- Photo editor: an added photo has its own tools (tap it): replace, turn, mirror, erase part (its mask), opacity, and its own exposure, contrast, colour and warmth. Shapes open their tools on a tap too.
- Photo editor: the rows of choices (filters, colours, selection) scroll sideways by touch again. A `.pad { touch-action: none }` rule meant for the signature box also caught rows with the `pad` class.
- Photo editor: the save screen has a Name field; after saving it closes and the picture shows again.
- Back: a page that sends its file on to another page keeps that file (IndexedDB `setbget-handoff`, store `back`, the last 6 pages). Back or a reload opens the page with the file again, not an empty "choose a file" page.
- Every file line ("name · size · tap to change") has an x that starts the tool again without the file.
- The simple photo editor (`photo-editor`) is removed; its address redirects to `photo-studio` (vercel.json).
- Spreadsheet tools read Google Sheets / LibreOffice `.ods` files (`readOds` in office-ops.js). An edited .ods is saved as .xlsx, which Google Sheets opens. The Android app is offered for .ods in "Open with" from the next app build.
- Still to come, mockup first: "Open with" lands on a preview with the actions for that file type (like WPS Office), and the preview has Edit.

## Tools home: file first, fewer choices (20 Dec 2026)

- `/tools/` starts with "Choose a file" (the same `open.js` as `/tools/open/`, which stays for the Android app).
  After a file is chosen only the tools that accept it show. Below it: six common jobs (`POPULAR` in
  `registry.js`), search, and the full list folded behind "All tools" (`#allTools` opens it).
- Tools pages share `tools/header.html` and `tools/footer.html`: no Jobs, Typing or Communities links. Pages with
  `data-tools-app` on the body get the tools' own bottom menu on phones, with one link back to the main site.
- The six common jobs are a judgement, not measured use. Change them when the visitor numbers say so.
- Job pages now have "Get your files ready": the notice's photo, signature and document sizes (`uploads` in the job
  format) open the matching tool already set up, with `?job=<slug>` giving a way back to the job.
- Tools that do one kind of job form a family (`FAMILIES` in `registry.js`): one card in the list, tabs on the page,
  and the chosen file follows you between tabs. Every old address still works and search still finds each tool.
- Next: better results for the top tools.

## Batch D: what shipped, and where it differs from the plan below

- New category "Word and Excel" with four pages: `word-to-text` (text, word / character / paragraph
  counts, copy, .txt download), `excel-viewer` (open .xlsx or CSV, pick a sheet, search all columns; the
  file's own row numbers stay on the left; 500 rows at a time), `excel-csv` (a sheet to CSV, or CSV to
  .xlsx) and `excel-to-pdf` (A4 portrait or landscape, columns fitted to the width, header row repeated).
- **No mammoth, no ExcelJS.** mammoth pulls in bluebird, which builds functions at run time and is blocked
  by our CSP (no `unsafe-eval`); ExcelJS is about 1 MB. Instead `tools/workers/office-ops.js` reads the
  zip with fflate (already shipped for PDF) and parses the few XML parts we need: document text, shared
  strings, cells, dates by number format. The worker is about 40 KB. Unit tests in
  `frontend/office-tools.test.js`.
- Roll numbers survive: leading zeros and long digit runs are written to .xlsx as text, and CSV is
  written with a byte-order mark so Excel opens Hindi and Bengali correctly.
- Old .doc and .xls files are not read; they get a clear message to save as .docx / .xlsx first.
- Excel to PDF draws the pages on canvas (so Hindi and Bengali render with our fonts) and joins them with
  a new `imagesToPdf` op in the PDF worker. The PDF text is therefore not selectable; the page says so.
- `tools/core/office.js` (loaded on office pages): worker jobs, table display (text only, never HTML from
  the file) and drawing a table onto pages. `excel-viewer` accepts `?q=` and `excel-to-pdf` `?orient=`.

## Batch C: what shipped, and where it differs from the plan below

- New pages: `resize-image` (pixels or cm at a DPI, keep shape, optional KB limit, JPG/PNG/WEBP),
  `edit-image` (crop, turn, flip, black and white), `set-dpi`, `photo-name-date`, `photo-signature-join`
  and `thumb-resize`.
- `thumb-resize` is not a new tool: a registry entry can name a `base` tool and reuse its panel and script.
  It opens the photo and signature resizer on a new "Thumb impression" kind with its own sizes, at its own
  address and name for search. My documents has a matching "Thumb impression" kind.
- Photo and signature resizer: a DPI choice (100 / 200 / 300, or `?dpi=`), written into the JPG.
- `tools/core/images.js` (loaded on image tool pages): DPI written into the JPG JFIF header or a PNG pHYs
  chunk without touching the pixels (tested in `frontend/image-tools.test.js`), KB fitting for JPG and
  WEBP, and text that shrinks to fit (Hindi and Bengali names work).
- Registry entries can ask for helper scripts with `uses` (crop uses the page stage from `pages.js`).
- Found in testing: drawing a crop or a hide box cleared the old result first, which moved the page
  under the finger mid-drag. The page stage now reports when a drag ends, and old results are cleared then.
- Address-bar presets: resize-image `?unit=cm&dpi=&max=`, set-dpi `?dpi=`, photo-name-date
  `?w=&h=&min=&max=&date=`, photo-signature-join `?layout=side&w=&h=&min=&max=`.

## Batch B: what shipped, and where it differs from the plan below

- Seven new PDF tools: `split-pdf`, `organize-pdf`, `pdf-to-jpg`, `sign-pdf`, `fill-pdf`, `edit-pdf`,
  `redact-pdf`. Compress PDF gained 100 KB / 200 KB / 500 KB / 1 MB chips.
- `tools/workers/pdf-ops.js` holds every PDF change (info, split, organize, stamp, fill, replacePages, zip)
  as plain functions on bytes, so `frontend/pdf-tools.test.js` runs them in Node. `build.js` bundles it with
  pdf-lib and fflate into `/tools/workers/pdf.worker.js`, which runs off the main thread.
- `tools/core/pages.js` (loaded on PDF tool pages only): worker jobs, page pictures with pdf.js, page
  ranges, a page grid, and a "page stage" for placing a picture (signature, text) or drawing boxes (hiding).
  Boxes are stored as fractions of the page as the reader sees it, and `placeOnPage` maps them onto the
  page's own coordinates for every /Rotate value.
- Text (typed signatures, added text, page numbers, watermarks) is drawn on a canvas with our own Noto
  fonts and placed as a picture, so Hindi and Bengali work. The standard PDF fonts cannot show them.
- Fill PDF: Hindi or Bengali answers are kept and drawn by the reader (NeedAppearances); locking
  (flattening) such answers is refused with a clear message.
- Hide parts: each page with boxes is redrawn at 200 DPI with the boxes painted in. Only kept pages are
  copied into the new file. The e2e test caught a first version that copied every page, which left the
  hidden text inside the file as an unused object.
- Organize uses buttons (turn, earlier, later, remove), not drag-and-drop; buttons work the same with touch,
  mouse and keyboard.
- Address-bar presets: split-pdf `?mode=each|every`, pdf-to-jpg `?format=png&dpi=300`,
  edit-pdf `?mode=numbers|watermark`.
- Any tool that changes a digitally signed PDF warns that the signature will show as invalid.

## Batch A: what shipped, and where it differs from the plan below

- One page per tool at `/tools/<slug>/` (`photo-resize`, `convert-image`, `merge-pdf`, `compress-pdf`,
  `age-calculator`), built by `frontend/build-tools.js` from `tools/registry.js`, `tools/tool.html` and
  `tools/panels/`. The hub at `/tools/` has search, categories, recently opened tools, "Works offline" marks
  and My documents. Old `/tools/#tab` links redirect to the tool page.
- `tools/core/kit.js` (shared helpers, preview, drop zone, presets from the address bar) and
  `tools/core/store.js` (My documents in IndexedDB). The old `tools/tools.js` was split into
  `tools/modules/<slug>.js` without changing how the tools work.
- Presets from the address bar: photo-resize `?kind=&w=&h=&min=&max=`, compress-pdf `?max=`,
  age-calculator `?cutoff=YYYY-MM-DD&min=&max=`.
- CSP on `/tools(.*)` with `connect-src 'self'`, plus `nosniff`, `Referrer-Policy` and
  `X-Frame-Options: SAMEORIGIN` site-wide. `script-src` also allows `'wasm-unsafe-eval'` (WebAssembly only,
  not JavaScript eval) for pdf.js now and libheif / qpdf later.
- Fonts self-hosted from `@fontsource-variable` (built into `/fonts/fonts.css`). **Not yet** on
  `offline.html`, `number-rush/` and `mock-tests/`, which use a different font set (42dot Sans, Inria Sans,
  Mada); those still load Google Fonts.
- Tools pages never call the API: social links come from `/site-links.json`, a copy written at build time.
  A change to the links in admin shows on tools pages after the next deploy.
- **Deferred to Batch B:** background workers for the tool code. The existing tools still run on the main
  thread as before (pdf.js already uses its own worker). Batch B adds `pdf.worker.js` when the new PDF
  tools need it.
- Tests: `frontend/tools.test.js` (pages, text in en/hi/bn, CSP rules, no outside hosts),
  service worker tests for offline tools pages, and `frontend/e2e/tools.e2e.js`, which runs each tool on a
  canary file under the production headers and fails on any request that leaves the site.

## Goal

Grow `/tools/` from 5 tools to about 22, all of them for getting application papers ready, and make
"your files never leave your device" something the browser **enforces**, not just a sentence on the page.

What makes this different from Jellykit, ihatepdf and iLovePDF: we know each exam's upload rules.
Every tool can open with the job's limits already filled in (Phase 1 builds the hook; the per-job kit
uses it next).

## Where we start

| Already there | File |
|---|---|
| Photo & signature resizer (3 photo + 3 signature presets, KB target) | `frontend/tools/tools.js` §Photo and signature |
| Images → one PDF | §Make one PDF |
| Compress PDF (pdf.js render + pdf-lib, patched pdfjs-dist) | §Compress PDF |
| Convert images | §Convert images |
| Age on cut-off date | §Age on cut-off date |
| pdf-lib loaded only when needed (`/tools/pdf.js`) | `tools/pdf-entry.js`, `build.js` |
| en / hi / bn text | `page-i18n.js` |
| Service worker with build-hashed cache (Number Rush only) | `service-worker.js` |

Problems found on the live site:

- No `Content-Security-Policy`, `X-Frame-Options` or `X-Content-Type-Options` on the frontend.
- Fonts load from Google (every visitor's IP goes to Google).
- `/tools/` is not cached for offline use.
- `paper-ui.js` fetches `${API}/site-links` and `build.js` preconnects to the API on the tools page, so
  the tools page talks to our API even though no tool needs it.
- Privacy page says nothing about files.
- All tools live on one tab page, so there is one URL for 5 tools (weak for search: people search
  "SSC photo resize", "PDF under 200 KB").

## Architecture

### 1. One page per tool

```
/tools/                       hub: search box, categories, recently used, "My documents"
/tools/<slug>/                one tool, own title, description and FAQ (en / hi / bn)
```

Source layout:

```
frontend/tools/
  index.html                  hub
  tool.html                   shared template; build.js stamps one copy per tool
  registry.js                 the list of tools: slug, category, i18n keys, module, library
  core/
    shell.js                  drop zone, file list, progress, preview, download, errors
    store.js                  "My documents" (IndexedDB)
    worker-client.js          run a job in a worker, with progress and cancel
    presets.js                read ?preset= / ?job= limits and fill the form
  tools/<slug>.js             one small module per tool (UI + calls into a worker)
  workers/
    pdf.worker.js             pdf-lib + pdf.js jobs
    image.worker.js           OffscreenCanvas jobs (falls back to main thread on old Safari)
    office.worker.js          mammoth + ExcelJS jobs
```

The existing tool code in `tools.js` is moved into `tools/<slug>.js` modules, not rewritten.
`/tools/#compress` style links keep working via a redirect map.

### 2. Libraries: served from our domain, loaded only when used

| Library | For | Size (min+gz, approx.) | Licence |
|---|---|---|---|
| pdf-lib (have) | build / edit PDFs | ~180 KB | MIT |
| pdfjs-dist (have, patched) | render PDF pages | ~350 KB + worker | Apache-2.0 |
| mammoth | read .docx | ~150 KB | BSD-2 |
| ExcelJS | read / write .xlsx | ~300 KB | MIT |

No CDN. esbuild bundles each worker; build.js hashes the file name. A tool page downloads only its own
module and the one worker it needs.

### 3. Privacy that the browser enforces

Response headers for `/tools/(.*)` in `frontend/vercel.json`:

```
Content-Security-Policy:
  default-src 'self';
  script-src 'self';
  worker-src 'self' blob:;
  connect-src 'self';
  img-src 'self' blob: data:;
  font-src 'self';
  style-src 'self' 'unsafe-inline';
  object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(self), microphone=(), geolocation=()
```

`connect-src 'self'` means the browser refuses any upload, even from a bug or a compromised library.
Vercel Analytics posts to `/_vercel/insights` on our own origin, so it still works.

Needed for this:

- Self-host the fonts (`/fonts/*.woff2`, OFL licences) for the whole site.
- Tools pages stop calling the API: build.js writes the site links into the page at build time, and skips
  the API preconnect for `/tools/`.
- The rest of the site gets `nosniff`, `Referrer-Policy` and `frame-ancestors 'none'` now; a full CSP for
  the main app (YouTube, Google sign-in, API) is a separate piece of work.

A test checks the built `vercel.json` so nobody loosens the tools CSP by accident.

### 4. Offline

`service-worker.js` gains a second cache for tools:

- Precache the hub, the template, `core/*` and the fonts.
- Each tool module and worker is cached the first time it is used (cache-first; names are hashed).
- Same rule as today: never decide "offline" ourselves; a failed navigation falls back to the cached page.

The hub shows a small "Works offline" mark next to each tool that is cached on this device.

### 5. My documents (on this device only)

`core/store.js` keeps files the user chooses to keep in IndexedDB: photo, signature, thumb impression,
certificates, and every tool's last result if the user ticks "Keep". Each tool's file picker offers
"From My documents" next to "Choose file". Nothing is stored unless the user asks; "Erase everything"
on the hub; storage meter like Jellykit's. Never synced, never sent to the server.

### 6. Presets and the job hook

Every tool accepts limits in the URL, so a job page can link straight to a filled-in tool:

```
/tools/photo-resize/?w=200&h=230&min=20&max=50&dpi=200&stamp=name,date
/tools/compress-pdf/?max=200
```

Phase 1 only reads these. The per-job kit (next phase) adds an "upload rules" block to the job format and
builds the links.

## The tools

Batches are ordered by value to applicants. Each batch ships on its own.

### Batch A: foundation (no new tools)

Tool page template, registry, hub with search, `core/shell.js`, worker client, the existing 5 tools moved
to their own pages, CSP + headers, self-hosted fonts, tools offline cache, privacy page "Your files"
section.

### Batch B: PDF (pdf-lib + pdf.js, no new library)

| Slug | Tool | Notes |
|---|---|---|
| `merge-pdf` | Merge PDFs | Images too: any mix of PDF / JPG / PNG becomes one PDF (absorbs "Make one PDF") |
| `split-pdf` | Split / extract pages | By range ("1-3, 5") or one file per page, zipped |
| `organize-pdf` | Delete, reorder, rotate pages | Thumbnail grid, drag to reorder |
| `compress-pdf` | Compress to target size | Add 100 / 200 / 500 KB / 1 MB presets and `?max=` |
| `pdf-to-jpg` | PDF → JPG | Pick DPI; one image or zip |
| `sign-pdf` | Sign PDF | Draw, type or use saved signature; place on page |
| `fill-pdf` | Fill PDF form | Only for PDFs with real form fields; flatten option |
| `edit-pdf` | Add text, page numbers, watermark | Three modes on one page |
| `redact-pdf` | Hide parts of a page (e.g. Aadhaar number) | Draw boxes; page is re-rendered as an image so the hidden text is truly gone; warns that the output is no longer searchable |

Zip output needs a small zip writer (fflate, MIT, ~8 KB).

### Batch C: images (Canvas, no new library)

| Slug | Tool | Notes |
|---|---|---|
| `photo-resize` | Photo & signature resizer (have) | Add DPI, `?` presets, "Save to My documents" |
| `resize-image` | Resize to px / cm / KB | |
| `convert-image` | JPG ⇄ PNG ⇄ WebP (have) | |
| `edit-image` | Crop, rotate, flip, grayscale | |
| `set-dpi` | Set DPI | Writes the JFIF density field; pixels untouched |
| `photo-name-date` | Name and date on photo | Strip below the photo, as SSC / RRB ask |
| `photo-signature-join` | Photo + signature in one image | Layouts: stacked, side by side |
| `thumb-resize` | Thumb impression resizer | Presets like the signature ones |

### Batch D: Word and Excel

| Slug | Tool | Library | Notes |
|---|---|---|---|
| `word-to-text` | Word → text + word count | mammoth | |
| `excel-viewer` | Open Excel / CSV | ExcelJS | Search and filter rows (merit lists, seat matrices) |
| `excel-csv` | Excel ⇄ CSV | ExcelJS | |
| `excel-to-pdf` | Excel / CSV → printable PDF | ExcelJS + pdf-lib | Fit columns to page width; landscape option |

Total after Phase 1: **22 tools** (5 existing, 17 new).

## Quality bar for every tool

- Works on a ₹10k Android phone in Chrome: large files are processed in a worker, page by page, with
  progress and a cancel button; memory errors become a clear message, not a frozen tab.
- Output previewed before download (re-use the existing preview code).
- Size shown before and after; when a KB target cannot be met, say so and offer the closest result.
- Full en / hi / bn text, keyboard accessible, works with the screen reader.
- No network request after the page has loaded (checked by an end-to-end test).

## Tests

- Unit (`node --test`): each worker job on fixture files in `frontend/tools/fixtures/` (small PDF with
  form fields, multi-page PDF, JPEG with EXIF rotation, .docx, .xlsx, CSV with Hindi text).
- Build test: every registry entry has a page, i18n keys exist in all three languages, CSP header present
  and unchanged for `/tools/(.*)`.
- E2E (Playwright, `e2e/tools.e2e.js`): for each tool, load a fixture, run it, assert the download, and
  assert that **no request** left the origin during processing (the same canary-file check we used on
  Jellykit and ihatepdf). One run with the network switched off after first load.
- Service worker test: tools pages open offline after one visit.

## Order and rough size

| Batch | Contents | Size |
|---|---|---|
| A | Foundation, move existing tools, CSP, fonts, offline, privacy text | Largest: about a week |
| B | 9 PDF tools | ~1 week |
| C | 8 image tools | ~4–5 days |
| D | 4 Word / Excel tools | ~3 days |

Each batch is its own PR. B, C and D can be built in parallel once A is merged (they touch separate
files: different worker, different tool modules).

## Not in Phase 1

- Phase 2: HEIC → JPG, unlock / protect PDF (qpdf or MuPDF WebAssembly), Word → PDF (simple
  documents), resume / bio-data builder, document scanner, merge Excel sheets.
- Phase 3: white background (in-browser model), OCR (tesseract.js with Hindi / Bengali).
- Never: PDF → Word with layout, PowerPoint, exact Word / Excel → PDF. These cannot be done well in a
  browser; we say so instead of shipping something poor.

## Next work (agreed 7 Dec 2026)

Order:
1. ~~More image formats~~ done: BMP and ICO out; GIF, BMP, AVIF, SVG, HEIC and TIFF in (libheif-js, utif2; loaded only when needed).
2. ~~Word viewer and Word to PDF~~ done (word-viewer, word-to-pdf): one .docx-to-pages renderer used by both. Close to Word's
   layout, not exact; the page says so. No upload and no server conversion.
3. ~~Image editor~~ done, later replaced by photo-studio (photo-editor: brightness / contrast / colour, text, draw, blur or cover, undo; pictures over 2800 px are shrunk to edit).
4. Real PDF editor (**step 1, text editing, built**: see "PDF editor step 1" below): change the existing text itself, not a box drawn over it. Group letters back into lines
   and paragraphs, keep font, size, colour and alignment, remove the old glyphs from the content stream,
   re-wrap in the same box, and say so when a near-match font has to be used. Scanned PDFs need OCR first;
   some Hindi / Bengali PDFs cannot be edited reliably. About 4-6 weeks, shipped in steps.
5. Excel editor, then Word editor.
6. Scanner, resume / bio-data builder, unlock / protect PDF, merge Excel sheets and a PDF viewer in between.

Rules: files never leave the device; no AGPL or paid editing engines (MuPDF, OnlyOffice).

## PDF editor step 1: text editing (built, `edit-pdf-text`)

- Page `/tools/edit-pdf-text/`. The person taps a piece of text on the page (paragraphs, or "Lines"), edits it in
  a box, and the old letters are taken out of the page content stream. The new text is written on the same page
  with the same font, size, colour and alignment, wrapped inside the same box. Undo keeps earlier versions.
- Code: `tools/workers/pdf-text.js` (content stream parser, following the text operators, font reading, grouping
  into lines and paragraphs), `tools/workers/pdf-textedit.js` (blocks for the page, taking letters out, laying
  out and writing new text), two worker jobs in `pdf-ops.js` (`textBlocks`, `editText`). Tests:
  `frontend/pdf-text.test.js` (reads the saved file with pdf.js to prove the old text is not extractable and not
  in the raw file) and two cases in `e2e/tools.e2e.js`.
- We read the text with our own small reader instead of pdf.js text items: removal has to rewrite the exact
  operators, so every letter must be tied to its operator. pdf.js still draws the pages and checks the result in
  tests. Letters of other blocks that share an operator (a table row in one TJ) stay exactly where they were:
  removed letters are replaced by an equal move in the same TJ. Old content streams are deleted from the file, and
  `/ActualText` marked content is turned into plain marked content on edited pages.
- Same font when the PDF's font has the typed letter. An embedded font is a subset, so only letters the file
  really shows count. A missing letter is written in the closest standard font (Helvetica, Times or Courier, by
  name and flags) and the page names the letters. A letter that no standard font has (for example the rupee sign)
  is refused with the letter named.
- Refused with a reason: scanned (picture-only) PDFs, no text, password-protected, Hindi and Bengali text (left as
  it is and marked), and text in form objects, turned text, Type 3 and vertical fonts.
- Known limits for the next steps: new text goes on top of the page (not at the old place in the drawing order);
  per-letter styles inside a block are kept by matching old and new letters, not by a style editor; no kerning in
  new text; a single short line can grow up to its neighbour or the page margin; Noto: see "Noto fonts" below.
- Next steps: the editor items of item 5 are all built; see the Excel and Word editor notes.

### Noto fonts in the PDF text editor (built)

- A letter that neither the PDF's font nor the standard fonts have (the rupee sign, Hindi, Bengali) is written in Noto
  Sans (regular, or bold when the text is bold). `tools/workers/pdf-noto.js` loads the static woff files from
  `/tools/fonts/` (copied by `build.js` from `@fontsource/noto-sans*`, SIL OFL; fetched only when such a letter is typed),
  shapes them with `@pdf-lib/fontkit` (MIT, with `regenerator-runtime` for its Indic shaper) and embeds a subset.
- Text we typed in Hindi or Bengali becomes a locked block afterwards (Indic text is never edited in place); Undo
  brings the earlier version back. Letters outside Noto (for example Chinese) are still refused with the letter named.

## PDF editor step 2: pictures and shapes (built, in `edit-pdf`)

- `edit-pdf` gained "Picture" (place and resize a PNG/JPG/WEBP, uses the existing `stamp` job) and "Shapes"
  (box, filled box, circle or oval, highlight, line; drag boxes on the page, then add them). `?mode=picture|shapes`.
- New worker job `drawShapes` draws real vector shapes (not pictures) through one display-to-page matrix that is right
  for every /Rotate value (`displayMatrix`, tested against the text editor's inverse). Highlight uses the Multiply
  blend so text under it stays readable.

## PDF editor step 3: adding pages (built, in `edit-pdf`)

- "Add pages" mode: blank pages (same size as this page, A4 upright or sideways, 1 to 50) or all pages of a second
  PDF, before or after this page or at the end. Worker job `insertPages`. `?mode=pages`. Deleting and reordering
  pages stays in `organize-pdf`.

## Excel editor (built, `excel-editor`)

- Open .xlsx or CSV, tap a cell, type a value, add rows at the end, undo, save. Worker job `editXlsx` patches the
  file's own sheet XML, so styles, widths, merged cells and other sheets are untouched. Replaced text is also emptied
  in the shared strings when nothing else uses it (the old words are gone from the file, tested). Replacing a formula
  cell drops the calculation chain and sets `fullCalcOnLoad`, so Excel recalculates when it opens the file.
- Not yet: inserting or deleting rows and columns in the middle (formulas and merged cells would need shifting),
  adding sheets, formulas typed in the page, formatting changes.

## Word editor (built, `word-editor`)

- Open .docx, change the words of any paragraph in a box (search to find one), save. Worker job `editDocx` patches
  `word/document.xml`: each `<w:t>` keeps its run (font, size, colour, bold), kept letters stay in their runs, new
  letters join the neighbouring run, tabs and line breaks are kept or removed as typed. The old words leave the file
  (tested). Paragraphs in text boxes, headers, footers, pictures and tracked-deleted text are not touched.
- Not yet: changing formatting, adding or deleting whole paragraphs, tables rows, and pictures.

## Merge Excel files (built, `merge-excel`)

- Join several .xlsx or CSV files: all rows in one sheet (header kept once, optional file-name column) or each file as
  its own sheet. Worker job `mergeTables`; roll numbers with leading zeros stay text.

## PDF viewer (built, `pdf-viewer`)

- Scroll pages drawn when they come into view, zoom 50 to 300%, go to a page, search a word (pages with counts, found
  text marked in yellow). A locked PDF asks for its password (pdf.js opens it; nothing is saved without the password,
  see "Unlock and protect PDF" below).

## Unlock and protect PDF (built, `unlock-pdf` and `protect-pdf`)

- No qpdf or MuPDF: `tools/workers/pdf-crypt.js` writes the PDF standard security handler itself (MD5, RC4, key rules,
  revisions 2 to 6) with Web Crypto for AES and SHA. Unlock takes a password (or none, for files that only restrict
  printing or copying) and rewrites the file without protection; protect writes AES-128 (V4, R4) with optional no copy
  and no print. `protect-pdf` is the same page as `unlock-pdf` opened in the other mode.
- Tests use real locked files made by pypdf (RC4 40 and 128, AES 128, AES 256 R5 and R6, owner-only; kept in
  `e2e/fixtures/encrypted/`), and pdf.js as the independent reader of what we protect.
- Limit: encrypted PDFs that pack their objects in object streams cannot be read by pdf-lib; they are refused with a
  clear message (open in a reader with the password and print to a new PDF).

## Bio-data and resume maker (built, `resume-builder`)

- A form (personal details, objective, education and experience rows, skills, declaration, place and date, photo and
  signature pictures) makes an A4 PDF with real, searchable text. Worker job `makeResume` (`pdf-resume.js`) writes
  everything in Noto Sans (embedded subset, shaped by fontkit), so Hindi and Bengali are real text, not pictures. Two
  arrangements: bio-data (personal details first) and resume (objective and experience first); long tables go on to
  further pages. Details can be remembered in this browser (localStorage, never uploaded); pictures are not.
- Labels come from the page language, so changing the language and making the PDF again gives that language's labels.

## Document scanner (built, `scan-document`)

- Photos of pages (camera on a phone), four draggable or arrow-key corners per page, a perspective warp to a flat A4
  sheet (homography solved in the page, bilinear sampling), looks: clean page (paper made white), black and white,
  as photographed; all pages into one A4 PDF through the existing `imagesToPdf` job. The PDF is pictures, not text
  (OCR is Phase 3). Not yet: automatic corner detection, live camera preview.
- With this, every item of "Next work" 1 to 6 is built.

## OCR: read text from scans (built, `ocr`)

- Photos or one scanned PDF (up to 30 pages) in English, Hindi + English or Bengali + English. The result is the text (copy, .txt) and a
  searchable PDF: the original page stays as it is and the words are written on top as invisible text (`pdf-ocr.js`, job `ocrPdf`;
  each word carries its exact text as ActualText so Hindi and Bengali search properly).
- Engine: tesseract.js 7 and tesseract.js-core (Apache-2.0), language files from tessdata_best, integer models (MIT packages
  `@tesseract.js-data/*`, Apache-2.0 data), all served from `/tools/lib/ocr/` and loaded only on the OCR page (about 4 MB of engine
  plus 1.4-3 MB per language, fetched once). The site's CSP already allows this (`wasm-unsafe-eval`, `worker-src 'self'`, no blob needed).
- Rejected: `@imgly/background-removal` for the next tool (AGPL-3.0).
- Limits: printed text only; Hindi and Bengali are less exact than English; pages are read at about 200 dpi, long side at most 3000 px.
- Not done yet: using OCR inside "Edit PDF text" for scanned PDFs.

## Photo background (built, `photo-background`)

- Cuts the person out of a photo and puts white, light blue, light grey or nothing (transparent PNG) behind them; a brush erases
  left-over background or brings back a missing part. Output is JPG (colour) or PNG (transparent); the exact size and KB is then set in
  "Photo and signature".
- Model: MODNet portrait matting (Apache-2.0), the unmodified ONNX export of Xenova/modnet shipped in the npm package
  `@dloizides/background-removal` (its NOTICE documents the source); run with onnxruntime-web (MIT, one thread, WebAssembly). Everything is
  served from `/tools/lib/bg/` and fetched only on this page: about 26 MB of model plus 15 MB of runtime, once; the page says so.
- Rejected: `@imgly/background-removal` (AGPL-3.0). A real portrait was cut cleanly in about 1.4 s (tested locally).
- Limits: made for one person facing the camera; hair and loose clothing edges need a look; no threads (the site is not cross-origin
  isolated), so large photos take a few seconds; photos are limited to 2400 px on the long side.

## Scanner: automatic corners and camera (built, in `scan-document`)

- Corners are found when a photo is added (`tools/core/corners.js`, plain JavaScript, no library): the biggest bright or dark patch in a small copy of
  the picture, its extreme points along the two diagonals, accepted only if it is a convex four-sided shape of 15-99% of the picture. Otherwise the
  old default corners stay. The person can still drag any corner. Tested on tilted, landscape and dark-sheet pictures.
- "Use the camera": live view, "Take photo" as many times as needed (back camera preferred), then "Done"; each shot gets the same corner guess.
  Needs the camera allowed for the site (`Permissions-Policy: camera=(self)` was already set). Tested with Chromium's fake camera.
- Limits: curled or very shadowed sheets and a sheet the same colour as the table can fool the guess; there is no edge-by-edge live outline.

## Form file checker (built, `file-checker`)

- Choose a photo or PDF, fill the form's rules (pixels, KB range, format; presets as in the photo tools) and read, line by line, what passes
  and what does not, in plain words. When something fails, one tap opens Photo and signature with the rules filled in
  (`/tools/photo-resize/?w=&h=&min=&max=`), or Compress PDF for a PDF. Nothing is uploaded.
- Not built, because it already exists: PDF watermark and page numbers (both are modes of "Edit PDF").

## QR code maker and reader (built, `qr-code`)

- Make: a link or text (up to 1000 characters) becomes a QR code at normal or strong error correction, downloaded as PNG or SVG (`qrcode`, MIT).
- Read: from a photo or screenshot, or live with the camera (`jsQR`, Apache-2.0); a found `http(s)` address gets an "Open the link" button, never opened
  automatically. Both libraries are bundled into `/tools/lib/qr.js` and loaded only on this page. Camera reading is not covered by an automated test.

## Use offline (built, on the tools hub)

- A "Use offline" section on `/tools/` saves every tool page and file (about 8 MB plus fonts) into the same cache the service worker already serves
  (`setbget-tools-v1`), so a tool never opened before also works with no internet. Optional, with sizes shown: reading scans (14 MB, English; Hindi and Bengali
  1.3 MB each) and Photo background (39 MB). Asks the browser to keep the data (`navigator.storage.persist`), shows the saved date, offers "Remove saved copy",
  and says when a newer build exists (Save again updates).
- `build.js` writes `/tools/offline-manifest.json` (build id, pages, groups with file sizes); the page fetches only addresses from it and from the pages' own
  script and style tags, all on this site. Nothing is sent anywhere.
- Not done: an installable web app (home-screen icon) for the tools; a "saved" mark that is only per tool, not per engine.

## Crop PDF, PDF details, Pictures from PDF (built, `crop-pdf`, `pdf-info`, `pdf-images`; jobs in `pdf-extras.js`)

- Crop: draw a box on the page; applied to all pages (the box as a share of each page) or one. Sets CropBox and MediaBox (rotated pages handled) and removes
  Trim/Bleed/Art boxes. The rest of the page is hidden, not erased (the page says so and points to Hide parts of a PDF).
- Details: read and change title, author, subject and keywords, or remove everything (also Creator, Producer, dates, XMP).
- Pictures: JPEG taken out byte for byte; 8-bit grey, RGB and palette pictures stored with Flate become PNG with the same pixels (PNG-predictor pictures reuse their data
  as it is). CMYK JPEG, other bit depths, other filters and transparency masks are left out and counted. Pictures under 24 px are ignored. Several come as one ZIP.

## Repair PDF and Compare PDFs (built, `repair-pdf`, `compare-pdf`)

- Repair (`pdf-repair.js`): the file is opened as it is first (pdf-lib reads objects in order, so a broken table or cut-off end often opens as it is and is simply
  written again). If that fails, the whole file is scanned for `N G obj ... endobj`, the objects are written again with a new table and trailer, and the result must
  open with all pages. Refused with a reason: locked files, files whose parts are packed in object streams, and files with no page tree left.
- Compare (`tools/core/textdiff.js`, `compare-pdf`): the words of each page, in order, compared word by word (changes shown as crossed-out red and underlined green;
  Hindi and Bengali work), with counts. Scanned PDFs have no words and say so. Pages are paired by number, so a page inserted early shows later pages as changed.

## Watermark on photos and Join photos (built, `image-watermark`, `photo-collage`)

- Watermark: words (English, Hindi or Bengali, via the shared text-picture helper) in the middle, a corner or tiled at an angle, in three sizes, strengths and colours,
  with a live preview; one photo downloads as itself (JPG or PNG as it was), several as a ZIP. The mark is baked in.
- Join photos: 2 to 9 photos as a grid, a row or a column, each cropped to fill its cell (square, wide or tall), with a gap and a white or black background;
  2000 px wide JPG.
- Already existed, so not rebuilt: crop, rotate and flip a picture (`edit-image`), blur or cover a part (`photo-editor`), resize to a KB limit (`resize-image`).
- Not built: automatic face blur and upscaling (both need a model download; to be weighed against size).

## PDF to Word (text) and PDF table to Excel (built, `pdf-to-word`, `pdf-to-excel`; `tools/core/pdftext.js`)

- The text pieces pdf.js finds on a page are grouped into lines (same level, left to right), paragraphs (a bigger gap than the usual line spacing) and table rows
  (pieces far apart are cells; cells whose left edges line up share a column). Tested on synthetic pieces and on a real PDF.
- PDF to Word: plain paragraphs with page breaks, as .docx (written with fflate, no library) and .txt; no fonts, pictures or tables, and the page says so. English,
  Hindi and Bengali pass through as text.
- PDF to Excel: each page that looks like a table (most lines with two or more cells) becomes a sheet; a preview is shown. No merged cells or lines.
- Both refuse a PDF with no words and point to the OCR tool. Not done: multi-column page ordering, tables that wrap across pages.

## Signature maker, Compare two texts and Word counter (built, `signature-maker`, `text-compare`, `word-counter`)

- Signature maker: draw on a pad (smoothed strokes, black or blue, three pen widths, undo and clear); the download is trimmed to the ink as a clear PNG or on white as a
  JPG, with a link to Photo and signature for the exact size a form wants.
- Compare two texts: the same word-by-word engine as Compare PDFs, on pasted text.
- Word counter (`tools/core/textstats.js`): words, letters as a reader sees them (Hindi and Bengali signs do not count as letters), sentences (also the danda),
  paragraphs, reading time and typing time at 40 words a minute.

## Where this leaves the list of "more tools"

Built since the file-tools plan: OCR, Photo background, scanner corners and camera, Form file checker, QR code, Use offline, Crop PDF, PDF details, Pictures from
PDF, Repair PDF, Compare PDFs, Watermark on photos, Join photos, PDF to Word (text), PDF table to Excel, Signature maker, Compare two texts, Word counter.
Not built: face blur and upscale (need a model each), OCR inside Edit PDF text, an installable app for the tools, grayscale PDF, PDF/A.

## OCR inside Edit PDF text (built, in `edit-pdf-text`)

- A scanned PDF (pages are pictures, or the text is invisible) no longer ends at a refusal: the page offers "Read this scan" with the three OCR languages. The scan is read
  on the device (shared reader, `tools/core/reader.js`, also used by the OCR tool), and the pieces found (paragraphs or lines, chosen as before) become tappable boxes.
- Changing one is a different job from changing real text (`pdf-scanedit.js`, job `editScan`): the old words are in the picture and cannot be removed, so the box is painted over with the
  paper colour (read from the picture around it) and the new words are written as real text in the ink colour (read from inside the box), in Helvetica or Noto, made smaller until
  they fit the box. The page says so. Undo works.
- Limits: pages turned sideways are refused; a plain font replaces the scan's own letters; photographs of uneven paper (shadows, folds) show a visible patch; the invisible
  text of a searchable scan (Tr 3) is still not treated as editable text, which is why the reading step is used.

## Installable app (built, on every tools page)

- `build-tools.js` writes `/tools/manifest.webmanifest` (scope, start address and id follow the tools base path, so they move with the tools to their own address) and every tools
  page links it, with a theme colour and an iPhone icon. Icons are the existing 192 and 512 pixel favicons. The hub's "Use offline" section gains an install button that appears
  when the browser offers installing, and explains Add to Home Screen otherwise (including iPhone). With the offline pack saved, the installed app works without internet.
- Checked with the browser's own installability test (only the "private window" reason remains in the test browser). Not checked: a real phone's Add to Home Screen.

## Blur faces and Make a photo bigger (built, `face-blur`, `photo-upscale`)

- Blur faces: faces are found on the device by Viola-Jones face data from tracking.js (BSD-3-Clause; copyright notice kept in `/tools/lib/face/LICENSE-tracking.txt`), plain scripts
  of about 200 KB with no WebAssembly and no eval. Each face gets a box (a little bigger than the detector's square); tap a box to remove it, drag to add one; then pixelate
  (default, irreversible), blur or cover. Found 3 of 3 faces in the sample group photo in under 100 ms. Frontal faces work best; sideways or shadowed faces can be missed, which the page says
  (that is why boxes can be added by hand).
- Rejected for face finding: MediaPipe's browser runtime (its glue code needs `eval`, which the tools pages forbid) and a TF.js model stack (large).
- Make a photo bigger: Lanczos resampling (`tools/core/resample.js`, tested in Node) at 2x, 3x or 4x, with optional unsharp sharpening; output limited to 24 million pixels; progress shown. It does not
  invent detail and the page says so. A neural upscaler (Real-ESRGAN class) was not added: no verified browser-ready weights with a clear licence and a small download; revisit if one turns up.

## Photo details, Passport sheet, Text to PDF, Marks calculator (built: `photo-details`, `passport-sheet`, `text-to-pdf`, `marks-calculator`)

- Photo details (`tools/core/exif.js`): reads camera, date and place (GPS) from a JPEG's Exif block, and counts XMP, comment and PNG text chunks. Removing them works on the file's bytes
  (the picture data is untouched: a test shows the output is byte-identical to the photo without Exif); the colour profile stays. A photo stored turned (orientation tag not 1) is
  turned upright first, so removing the tag cannot rotate it. JPG and PNG only. No map link is made (that would send the place to another site).
- Passport sheet: place a frame of the chosen size (35 x 45 mm, 2 x 2 in, 25 x 35, 20 x 25) on the face, choose 4 x 6 in, 5 x 7 in or A4, and the photos are laid out at 300 dpi at real
  size with 5 mm margins and 2 mm gaps (the paper is turned if that fits more), with optional cut lines; downloads a 300 dpi JPG and a PDF page of the real paper size.
- Text to PDF (`pdf-textdoc.js`): A4 pages of real text (Noto Sans, subset) in English, Hindi and Bengali with an optional heading and three sizes. Shaped Indic words are drawn with the exact
  word attached as ActualText, so search and copy in viewers that honour it use the right letters (pdf.js lists them in drawing order; the page says copying can reorder in some readers).
- Marks calculator (`tools/core/marks.js`): marks to percentage with the usual division, CGPA to percentage (multiplier 9.5 by default, editable) and percentage to CGPA.

## Where to start next (notes of 7 Dec 2026)

- Done and merged: Batches A-D, app links and offline (#46), more image formats (#47, #48), Image to PDF
  (#49). All 23 tool pages answered on the live site on 7 Dec 2026 (load check only).
- Next: item 4 above, the real PDF editor. Start from the latest `origin/main`. Word pages are drawn by
  `tools/core/docpages.js` from `tools/workers/docx-model.js` (headers, footers, text boxes and columns not
  drawn; the PDF is made of page pictures, so its text cannot be selected).
- Not yet tried on a real phone: Android opening a shared room link in the app (release 1.0.11), Android
  offline use, and a real iPhone HEIC photo in Convert Image.
- iPhone link opening waits for a paid Apple Developer team (see `mobile/README.md`).
- tools.setbget.in is for later. "My documents" and offline copies do not move between addresses, and the
  iPhone app's app-bound domain list has 9 of 10 places used.

## Decisions needed

1. **One page per tool** (recommended, for search and the job links) vs keeping the tab page.
2. **Tools pages stop calling the API** so `connect-src 'self'` can hold. Footer links become build-time.
3. **Self-host fonts site-wide** (recommended) vs only on tools pages.
4. **"My documents" in Batch A** vs after Batch D. Recommended: Batch A, because the per-job kit and
   most tools reuse it.

## App design: "coloured pencil" (December 2026)

Only inside the Android and iPhone app (user agent `SetBecomeGetApp`); the website is unchanged. The app is a shell
around setbget.in, so this ships with the website and needs no app release, except Save to phone on Android.

- `app-boot.js` (first script of every page except the exam and Number Rush) adds `app-shell`, and loads
  `app-shell.css` and `app-shell.js` (build gives them versioned addresses; the service worker keeps all three).
- `app-shell.js` draws the top bar (title with a double pencil line, Back on sub-pages), the bottom menu with
  coloured icons, the first question ("Prepare for exams and jobs" / "Work with files"), More and Practice.
  The choice is `setbget_app_mode` (`student` or `tools`) in localStorage; tools users start at `/tools/`, and
  have a four-tab menu (Tools, All tools, My documents, More). Changed any time in More.
- The tools home shows one view at a time from the address hash (`#allTools`, `#myDocs`, `#offlinePack`, `#more`).
- A finished file: Save to phone and Share replace the menu. Android: `SaveFilePlugin.java` (pieces in, then Downloads
  through MediaStore, or the share sheet through FileProvider). iPhone: the share sheet ("Save to Files").
  Needs a new Android build; an older app is asked to update. iPhone Info.plist has `NSPhotoLibraryAddUsageDescription`.
- Tests: `app-shell.test.js` (texts in three languages, files, Java part) and `e2e/app.e2e.js`.
- Done: frame, first question, tools side, More, Practice, every tool page (checked at 390 px, no sideways scroll).
  Jobs: chips All / New / Closing soon / Saved (New uses `sort=newest` on the jobs API, which now also returns `publishedAt`
  and `createdAt`), search and filters from the top bar, red days-left under 5. Job page: summary card, folding sections,
  bookmark and share in the top bar, fixed "Apply on official site" bar.
  Today (closing soon, New jobs shortcut, Daily learning, quick start), Alerts (All / Unread, mark all read, red dot on the
  bell) and Profile (counts, About you, Account, Sign out) are drawn by `app-shell.js` from the API, with a sign-in card when
  signed out. The app design is now complete; what remains is trying it on real phones.
- Not tried on a real phone yet, nor Save to phone on a real Android (the plugin cannot be built here).

## Photo studio (December 2026)

A new tool, `photo-studio`, first tab of the "Edit photo" family: a lite photo editor. The picture is never changed;
the edits are a list (turn, flip, straighten, crop, tone and colour, curve, filter, text, brush strokes) drawn again on every change, so
Undo and Redo are exact and saving works from the original, not from the screen.

- The screens follow the approved mockup (claude.ai artifact "Photo editor", 12 screens plus Effects, Add and Form size) box for box; it was
  compared at 384 x 736. Top bar: close, undo, redo, compare, layers, export. A tool opens in place of the tool strip, with Cancel and Apply;
  everything done inside one tool is one step of Undo.
- Tools: Crop (shapes, ruler to straighten, quarter turn, mirror, typed size in px, cm, mm or inch at 300 dpi), Adjust (Light, Colour, Detail, and
  Curves for all or one channel, drawn on the picture), Select (person, background, everything, brush, lasso, box or oval, wand; then Cut out or
  Adjust only that part), Retouch (spot heal, clone, smooth skin, lighten, darken, blur, with a magnifier), Filters (13, with strength), Text (six
  fonts, size, colour, spacing, outline), Draw (pen, brush, marker, spray, eraser), Background (clear, colour, your photo, blur, with a before and
  after line), Effects (vignette, blur back, sharpen, grain, glow, pixelate), Add (photo, shapes, signature, text, colour fill), Form size (sizes
  with a check of size, file and background) and Layers (blend, opacity, order, mask, duplicate, merge, delete).
- Save shows the real file size before saving: JPG, PNG, WebP or PDF, any size, and "Keep the file under" a number of KB.
- A mask is a list as well (what it starts from, then strokes, areas, turned over), used for selections, cut-outs and layer masks alike.
- Form sizes are named by use ("Form photo"), not by exam: each exam's notice decides, and the numbers differ between them.
- Engine: `tools/core/studio.js` (tone, curves, filters, geometry) and `tools/core/studio-brush.js` (brushes, heal, wand, outlines, effects), both plain
  functions tested in `studio.test.js` and `studio-brush.test.js`. Icons: `tools/core/studio-icons.js` (Lucide, ISC). Tool: `tools/modules/photo-studio.js`.
  Browser tests of every tool in `e2e/app.e2e.js`.
- The old Photo editor, Crop and rotate, Watermark and Blur faces stay until the studio does what they do.

## Check signature (built, `check-signature`, and a bar in `pdf-viewer`; `tools/core/sigcheck.js`, `cca-roots.js`, `sigview.js`)

Indian certificates (e-Aadhaar, e-District income, caste and birth certificates) are signed PDFs. Adobe Reader shows them
with a yellow "Validity unknown" until India's root certificates are imported by hand. We do the same checks as Adobe, on
the device and offline, with India's six CCA root certificates (2007, 2011, 2014, 2015 SPL, 2022, 2022 SPL, from
cca.gov.in, fingerprints checked by `sigcheck.test.js`) built in, so there is nothing to set up.

- Checks, per signature: the signed bytes are unchanged (hash of the byte range = the signed `messageDigest`, or the
  SHA-1 inside `adbe.pkcs7.sha1`); the CMS signature is the signer's (Web Crypto: RSA PKCS#1, RSA-PSS, ECDSA); the
  chain leads to a built-in root, each certificate verified and valid at signing time; not cancelled, from the OCSP
  answers or CRLs the file carries (Adobe's revocation attribute); nothing added after signing except later signatures.
- The answer, as Adobe gives it but in plain words: green "Signature is valid", amber "Can't confirm who signed",
  red "Changed after signing" or "Signature is not valid". The worst signature decides the file's answer.
- "Show the signed version" cuts the file back to the end of the signed range: what the signer actually signed.
- Forgeries it must refuse, each with its own test file: a certificate issued by someone who is not an authority
  (`rogue.pdf`), and a signed file changed and then signed again with a self-made certificate (`resigned.pdf`). An
  addition is only fine when a later, valid signature covers the whole file; added checking records (DSS, timestamp) are amber.
- Not done: asking a CA's OCSP server online (pages may only talk to our own site), so when a file carries no
  record the result says "Not checked whether it was cancelled". Timestamp tokens are not checked separately.
- Tests: `sigcheck.test.js` (a throwaway test PKI and signed PDFs in `e2e/fixtures/signed/`, remade with
  `node make-signed.js`) and a browser test for the tool and the viewer bar.

## Words in the photo editor (built, tool `words` in `photo-studio`; `patch`, `inkOf` and `wordUnits` in `tools/core/studio-brush.js`)

Tap Words and the photo is read on the device (the same reader as OCR: English, Hindi, Bengali). Every line, or every
single word, gets a box. Tap one, type, and the new words stand in its place in the look of the photo.

- The old words are covered by a retouch step of kind `patch`: each column goes smoothly from the paper above to the paper
  below, with a little of the paper's grain. On a tilted page a line is covered word by word.
- The new words are a normal text layer with `words: { cover, ink }`. Size, tilt, letter spacing and font (Noto Sans,
  Georgia or Courier New by measured width) come from the found words; the colour is the ink's. "Put back" removes both.
- An empty line removes the words and keeps the paper. All of one visit to the tool is one Undo step.
- The picture is read as it is turned and mirrored now, so a sideways photo is turned first and then read.
- Limits: a busy background (a pattern or a picture behind the words) is smoothed over, not rebuilt; handwriting is not read.
