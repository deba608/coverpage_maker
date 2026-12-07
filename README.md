<p align="center">
  <img src="docs/banner.svg" alt="Coverpage Maker - pick a template, fill the form, download a print-ready A4 PDF" width="100%">
</p>

<p align="center">
  <b>Print-ready A4 coverpages</b> for lab records, assignments and term papers.<br>
  <sub>Pick a template, fill the form, and download a PDF that matches the preview exactly.</sub>
</p>

<p align="center">
  <a href="https://nextjs.org"><img src="https://img.shields.io/badge/Next.js-16-1C2B6B?style=flat-square&logo=nextdotjs&logoColor=white" alt="Next.js 16"></a>
  <a href="https://react.dev"><img src="https://img.shields.io/badge/React-19-1C2B6B?style=flat-square&logo=react&logoColor=white" alt="React 19"></a>
  <a href="https://www.typescriptlang.org"><img src="https://img.shields.io/badge/TypeScript-5-1C2B6B?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 5"></a>
  <a href="https://tailwindcss.com"><img src="https://img.shields.io/badge/Tailwind-4-1C2B6B?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4"></a>
  <a href="https://pptr.dev"><img src="https://img.shields.io/badge/PDF-Puppeteer-4A5165?style=flat-square" alt="Puppeteer"></a>
  <a href="https://vitest.dev"><img src="https://img.shields.io/badge/tests-Vitest-D6453D?style=flat-square&logo=vitest&logoColor=white" alt="Tested with Vitest"></a>
  <a href="https://nodejs.org"><img src="https://img.shields.io/badge/Node-20.9%2B-4A5165?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js 20.9 or newer"></a>
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#templates">Templates</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#scripts">Scripts</a> ·
  <a href="#documentation">Documentation</a>
</p>

---

<p align="center">
  <img src="docs/app.png" alt="The Coverpage Maker editor: template shelf, details form, and a live A4 preview" width="100%">
  <br>
  <sub><b>The editor</b> - browse templates, fill in your details, and adjust the page in place.</sub>
</p>

## Overview

Coverpage Maker is a local-first web app for the coverpage that sits on top of every lab record, assignment and term paper. Choose a template, fill in the fields, and download an A4 PDF that matches the preview exactly.

- **Accurate by construction.** The preview and the PDF route mount the same React layout component. There is no second HTML template to keep in sync.
- **One form, every template.** Common fields such as name, roll number and branch carry across when you switch templates.
- **Fast for one, built for a class.** Generate a single PDF, a ZIP of per-student PDFs, or one merged file from a CSV or spreadsheet paste.

## Features

| | |
|---|---|
| **Edit on the page**<br>Click a section, double-click any text to type it in place, drag the seal, resize it from the corner handle. The preview *is* the editor. | **9 templates, 3 layouts**<br>University lab records, assignment covers and Word-style term papers - all sharing a small set of carefully measured layouts. |
| **True WYSIWYG PDFs**<br>Preview and PDF render the same layout component, so what you arrange is exactly what prints. | **Whole-class mode**<br>Upload a CSV or paste cells from Excel/Sheets. Get a ZIP of individual PDFs or one merged file, in staple order. |
| **Bring your own coverpage**<br>Drop the PDF you already use. The college name, seal and blank fields are detected in-browser, then you fix and save. | **Yours stays yours**<br>Templates and tweaks live in `localStorage`. Export a backup, restore it anywhere, or share a template by link. |

## Templates

Nine ready-made coverpages across three shared layouts. Swap templates without retyping - common fields such as name, roll number and branch carry over.

<table>
  <tr>
    <td align="center" width="33%">
      <img src="public/templates/sambalpur-lab/thumb.png" width="170" alt="SUIIT lab record coverpage"><br>
      <sub><b>SUIIT</b><br>Lab record · classic seal</sub>
    </td>
    <td align="center" width="33%">
      <img src="public/templates/pol-sc/thumb.png" width="170" alt="Political Science term paper coverpage"><br>
      <sub><b>Political Science</b><br>Term paper · word cover</sub>
    </td>
    <td align="center" width="33%">
      <img src="public/templates/bed-med/thumb.png" width="170" alt="B.Ed–M.Ed internal assignment coverpage"><br>
      <sub><b>B.Ed–M.Ed</b><br>Internal assignment · submission page</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%">
      <img src="public/templates/biotech/thumb.png" width="170" alt="Biotechnology assignment coverpage"><br>
      <sub><b>Biotechnology</b><br>Assignment · submission page</sub>
    </td>
    <td align="center" width="33%">
      <img src="public/templates/economics/thumb.png" width="170" alt="Economics project work coverpage"><br>
      <sub><b>Economics</b><br>Project work · word cover</sub>
    </td>
    <td align="center" width="33%">
      <img src="public/templates/education/thumb.png" width="170" alt="Education practical report coverpage"><br>
      <sub><b>Education</b><br>Practical report · submission page</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%">
      <img src="public/templates/env-sc/thumb.png" width="170" alt="Environmental Science assignment coverpage"><br>
      <sub><b>Environmental Science</b><br>Assignment · word cover</sub>
    </td>
    <td align="center" width="33%">
      <img src="public/templates/history/thumb.png" width="170" alt="History term paper coverpage"><br>
      <sub><b>History</b><br>Term paper · word cover</sub>
    </td>
    <td align="center" width="33%">
      <img src="public/templates/idc/thumb.png" width="170" alt="IDC Economics assignment coverpage"><br>
      <sub><b>IDC Economics</b><br>Assignment · word cover</sub>
    </td>
  </tr>
</table>

See any template at true A4 size with sample values: `/dev/preview?template=<id>`.

## Quick start

**Requirements:** Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), pick a template, fill the required fields, and choose **Download PDF**.

If the render route is unavailable, `Ctrl+P` prints the same A4 sheet from the browser.

## How it works

> **Design principle:** layouts are code, templates are data. A layout is written once; every template on it is a `template.json` plus a logo - no CSS, no code.

```mermaid
flowchart LR
    T["template.json<br>+ logo"] --> L["Layout component"]
    V["Your details"] --> L
    L --> P["Live preview"]
    L --> R["POST /api/render"]
    R --> C["Headless Chromium"]
    C --> PDF["A4 PDF"]
```

The preview and the PDF route mount the *same* layout component. There is no second HTML template to keep in sync, which is why the output cannot drift from what you see on screen.

## Editing in the preview

The page is the editor. Every gesture maps onto a brand knob the PDF route also uses.

| Gesture | What it does |
|---|---|
| Click a section | Opens controls for that region - heading, seal, title or details |
| Double-click text | Type it in place; press Enter to commit, Esc to cancel |
| Drag the seal | Moves it on the X/Y axes |
| Drag the blue corner handle | Resizes the seal |
| Drag the heading block | Shifts the content top |
| **Add a text box** then click the page | Places free-form text you can edit, move, resize or delete |

Fine-tuning lives in the **Customize** panel: border style, ink colour, typeface, seal size and alignment, and a replacement seal upload. Reset returns to exactly what the template ships.

## Whole-class mode

A class list rarely repeats the lab name or semester on every row. So:

- **The form holds the constants** (lab name, semester, branch).
- **The sheet holds what varies** (name, roll number).
- A CSV column, when present, always wins; a missing column falls back to the form value.

Upload a CSV or paste straight from Excel/Sheets. Download either a ZIP of per-student PDFs or one merged PDF in row order (up to 200 pages). Need a starting point? The panel exports a ready-to-fill CSV template.

## Bring your own coverpage

Open **`/import`** and drop the PDF you already use. Parsing and field detection run entirely in the browser - the file never leaves the machine. Check the guessed template, fix any labels or slots, add your seal, and save it to your shelf.

- **Customize** the border, ink, font, seal position and size.
- **Export / restore a backup** as a single JSON file.
- **Share an imported template** by link; oversized logos are stripped gracefully.

## Add a template

A genuinely new design is a layout component. Everything else is data:

```
lib/templates/<your-id>/template.json
public/templates/<your-id>/seal.png
lib/templates/registry.ts          # one import + one entry
```

Then generate its thumbnail and record a visual baseline:

```bash
node scripts/make-thumb.mjs your-id
npm test
npm run test:visual
```

The full field-by-field guide, including slots, input types and brand knobs, is in **[docs/adding-a-template.md](docs/adding-a-template.md)**.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server on `:3000` |
| `npm run build` / `npm start` | Production build and serve |
| `npm test` | Schema + layout unit tests (Vitest) |
| `npm run test:watch` | Unit tests in watch mode |
| `npm run test:e2e` | Drives the real form, asserts `%PDF` bytes (dev server running) |
| `npm run test:visual` | Pixel-diffs every template against `tests/visual/` baselines |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |

## Project structure

```
lib/layouts/      shared layout components (classic-seal, submission-page, word-cover)
lib/templates/    one folder per template: template.json (+ registry entry)
lib/pdf/          Chromium wrapper + standalone HTML builder for the render route
lib/import/       PDF parsing, field classification, localStorage storage
lib/bulk/         CSV parsing, matching, ZIP writing
components/       picker, dynamic form, scaled preview, customize + bulk panels
app/api/render/   POST { templateId | meta, values | rows } → application/pdf
app/dev/preview/  any template at true A4 size with sample values
app/import/       drop an existing coverpage PDF and turn it into a template
scripts/          PDF inspection, logo extraction, thumbnails, checks
docs/             design spec, plan, template authoring guide
```

## Data and privacy

There is no account, database, or analytics. Templates, overrides and form values live in your browser's `localStorage`; backups and share links are the only ways they leave by your hand. Downloading a PDF posts the selected template and values to `/api/render`, which renders the file and returns it.

## Documentation

| Doc | Why read it |
|---|---|
| [docs/adding-a-template.md](docs/adding-a-template.md) | Turn a `template.json` + logo into a live template |
| [docs/template-pipeline.md](docs/template-pipeline.md) | Source PDF → measured layout, step by step |
| [docs/design/coverpage-maker-design.md](docs/design/coverpage-maker-design.md) | The notebook visual identity and layout decisions |
| [docs/plans/coverpage-maker-plan.md](docs/plans/coverpage-maker-plan.md) | Original build plan and milestones |

---

<p align="center">
  <sub>Built with Next.js 16 · React 19 · TypeScript · Tailwind · zod · Puppeteer + <code>@sparticuz/chromium</code></sub>
</p>
