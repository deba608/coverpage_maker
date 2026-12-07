<div align="center">

<img src="public/web-app-manifest-512x512.png" alt="Coverpage Maker" width="88" />

# Coverpage Maker

**Print-ready A4 cover pages for university labs and assignments.**
Pick a template, fill in the form, download the PDF — no Word formatting to fight.

[![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-087EA4?logo=react&logoColor=white)](https://react.dev)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vitest](https://img.shields.io/badge/tested_with-Vitest-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev)
[![License: MIT](https://img.shields.io/badge/license-MIT-yellow)](LICENSE)

[Features](#features) · [Templates](#template-gallery) · [Getting started](#getting-started) · [Scripts](#scripts) · [Documentation](#documentation) · [About](#about)

</div>

<p align="center">
  <img src="docs/assets/app-preview.png" alt="Coverpage Maker editor: template picker, details form and live A4 preview" width="100%" />
</p>

## Features

**Editing**
- **Live A4 preview** — every edit redraws instantly, and the preview is geometrically identical to the exported PDF.
- **Direct manipulation** — click to select, drag to move, hold <kbd>Shift</kbd> to constrain, and double-click text to edit it in place. Box-select multiple elements, use rulers and guides, or align any element to the page.
- **Rich text control** — font family, size, weight, style, color, highlight, alignment and spacing, applied per selection.
- **Safe experimentation** — undo, redo and reset-to-template-defaults, plus autosave to browser storage.

**Templates**
- **9 built-in cover pages** across three layouts: classic seal, submission page and word cover.
- **Customize without touching files** — override institution name, address, seal, accent color and logo placement, then keep those overrides per template.
- **Import your own design** — drop a PDF you already use; the app extracts the college name, seal and form fields for review.
- **Share templates by link** — the whole definition travels in the URL fragment, so nothing is uploaded.

**Output**
- **Print-ready PDF** — rendered server-side in headless Chromium with embedded fonts and inlined assets, at exact A4 with zero margins.
- **Whole-class generation** — upload a CSV/Excel list or paste rows from Sheets, validate every row, then download a ZIP of individual PDFs or one merged PDF (up to 200 pages).
- **Backup and restore** — export all templates, overrides and form values as a single JSON file.
- **Print fallback** — <kbd>Ctrl</kbd>+<kbd>P</kbd> prints the preview as a full A4 sheet if the PDF route is unavailable.

## Template gallery

<table align="center">
  <tr>
    <td align="center" width="33%">
      <img src="public/templates/sambalpur-lab/thumb.png" width="200" alt="SUIIT Lab Record template"><br>
      <b>SUIIT - Lab Record</b><br>
      <sub>Lab record · Classic seal</sub>
    </td>
    <td align="center" width="33%">
      <img src="public/templates/pol-sc/thumb.png" width="200" alt="Political Science Term Paper template"><br>
      <b>Political Science</b><br>
      <sub>Term paper · Word cover</sub>
    </td>
    <td align="center" width="33%">
      <img src="public/templates/bed-med/thumb.png" width="200" alt="B.Ed-M.Ed Internal Assignment template"><br>
      <b>B.Ed–M.Ed</b><br>
      <sub>Internal assignment · Submission page</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%">
      <img src="public/templates/biotech/thumb.png" width="200" alt="Biotechnology Assignment template"><br>
      <b>Biotechnology</b><br>
      <sub>Assignment · Submission page</sub>
    </td>
    <td align="center" width="33%">
      <img src="public/templates/economics/thumb.png" width="200" alt="Economics Project Work template"><br>
      <b>Economics</b><br>
      <sub>Project work · Word cover</sub>
    </td>
    <td align="center" width="33%">
      <img src="public/templates/education/thumb.png" width="200" alt="Education Report template"><br>
      <b>Education</b><br>
      <sub>Report · Submission page</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%">
      <img src="public/templates/env-sc/thumb.png" width="200" alt="Environmental Science Assignment template"><br>
      <b>Environmental Science</b><br>
      <sub>Assignment · Word cover</sub>
    </td>
    <td align="center" width="33%">
      <img src="public/templates/history/thumb.png" width="200" alt="History Term Paper template"><br>
      <b>History</b><br>
      <sub>Term paper · Word cover</sub>
    </td>
    <td align="center" width="33%">
      <img src="public/templates/idc/thumb.png" width="200" alt="IDC Economics Assignment template"><br>
      <b>IDC Economics</b><br>
      <sub>Assignment · Word cover</sub>
    </td>
  </tr>
</table>

## How it works

A template is **data, not code**: a `template.json` naming its layout, branding and form fields. The same rendered page is used for the on-screen preview and for the PDF, which is why the two never drift apart.

```
template.json ──► DynamicForm ──► values ──► layout component ──┬──► live preview (same CSS)
                                                                └──► buildHtml() ──► Chromium ──► PDF
```

- `app/api/render/route.ts` accepts one or many value sets and returns a PDF stream.
- `lib/pdf/render.ts` produces one self-contained HTML document; Chromium paginates each A4-height root onto its own page.
- `@sparticuz/chromium` supplies the serverless binary on Vercel, while local development reuses your installed Chrome.

## Getting started

**Prerequisites:** Node.js 20.9 or newer, npm 10 or newer, and a Chrome/Chromium binary for PDF rendering. If Puppeteer cannot find one, install it with `npx puppeteer browsers install chrome` or set `PUPPETEER_EXECUTABLE_PATH`.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

For a production build:

```bash
npm run build
npm run start
```

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the Turbopack dev server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript, no emit |
| `npm test` | Unit and component tests (Vitest) |
| `npm run test:watch` | Vitest in watch mode |
| `npm run test:e2e` | Drive the real app and verify a generated PDF |
| `npm run test:visual` | Pixel-diff every template against its baseline |

`test:e2e` and `test:visual` expect the dev server on port `3000`. Visual baselines live in `tests/visual/`; pass `--update` to `scripts/visual-check.mjs` after an intentional layout change.

## Project structure

```
app/                  App Router pages
  page.tsx            Editor: template picker, form and preview
  import/             PDF template importer
  api/render/         PDF rendering endpoint (Puppeteer + Chromium)
  dev/preview/        Bare A4 preview used by visual tests and thumbnails
components/           Editor UI: form, preview, toolbars, bulk panel…
lib/
  templates/          Template JSON, schema and registry
  layouts/            classic-seal · submission-page · word-cover
  pdf/                HTML build and browser lifecycle
  bulk/               CSV/Excel parsing and ZIP writing
  import/             PDF text and asset extraction
  customize.ts        Brand overrides and field styling
  share.ts            URL-fragment template sharing
public/
  templates/          Seals, logos and picker thumbnails
  fonts/              Self-hosted Tinos for preview ↔ PDF parity
docs/                 Design notes, pipeline and how-to guides
scripts/              Dev tools: inspect PDFs, thumbnails, e2e and visual checks
tests/visual/         Per-template visual baselines
```

## Adding a template

No CSS and no components required — add data:

1. Create `lib/templates/<id>/template.json` with the layout, brand and fields.
2. Drop the seal or logo in `public/templates/<id>/`.
3. Register the JSON in `lib/templates/registry.ts`.
4. Generate a picker thumbnail with `node scripts/make-thumb.mjs <id>` (dev server running).
5. Run `npm test` to validate the definition and `npm run test:visual` to record its baseline.

See [docs/adding-a-template.md](docs/adding-a-template.md) for every knob, and [docs/template-pipeline.md](docs/template-pipeline.md) for the full source-PDF-to-template workflow.

## Deployment

The app runs on Vercel at **[coverpage-maker.vercel.app](https://coverpage-maker.vercel.app)** — project `coverpage-maker`, Next.js preset, Node.js 24.x. No environment variables are required.

### What makes the deploy work

`next.config.ts` handles the two things a stock Next.js deploy would miss:

- **`serverExternalPackages`** keeps `@sparticuz/chromium`, `puppeteer-core` and `puppeteer` out of the bundle, so the Chromium binary stays intact in `node_modules`.
- **`outputFileTracingIncludes`** ships the files the render route reads with `fs` at runtime: layout CSS, template artwork, self-hosted fonts and the Chromium binary. Without it the serverless function has no page CSS, logos or fonts.

Production drives `puppeteer-core` against `@sparticuz/chromium` (a Lambda-sized build); development reuses your installed Chrome.

### Runtime limits

| Setting | Value |
|---|---|
| Node.js | 24.x |
| PDF function memory | 2048 MB |
| PDF function timeout | 60 s |
| Chromium cold start | ~2 s, then the browser is reused per warm instance |
| Bulk ZIP concurrency | 5 PDFs at a time |

A merged PDF is rendered in a single Chromium pass — one A4-height root per page — so a merged whole-class export costs one invocation, not one per student.

### Deploying

This checkout is not linked locally. To deploy from the CLI:

```bash
vercel link       # select dev811s-projects/coverpage-maker
vercel --prod     # build and promote to the production alias
```

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/deba608/coverpage_maker)

Any Node host that can run headless Chromium will work. In production the renderer expects a Lambda-compatible Linux x64 target with a writable `/tmp` for Chromium extraction; a normal Windows or macOS server would need its own browser wiring.

## Documentation

| Document | Covers |
|---|---|
| [Design spec](docs/design/coverpage-maker-design.md) | Problem, scope and layout architecture |
| [Template pipeline](docs/template-pipeline.md) | Source PDF → measured geometry → live template |
| [Adding a template](docs/adding-a-template.md) | JSON reference and verification steps |
| [Document editor](docs/plans/document-editor.md) | In-place text editing model |
| [Feature plan](docs/PLAN.md) | Bulk mode and quality-of-life roadmap |

## About

Coverpage Maker turns the cover pages students rebuild by hand for every lab report and assignment into reusable, data-driven templates. The on-screen preview and the exported PDF come from the same renderer, so what you see is what prints.

- **Author:** [Debashish Pradhan](https://github.com/deba608)
- **Live app:** [coverpage-maker.vercel.app](https://coverpage-maker.vercel.app)
- **Source:** [github.com/deba608/coverpage_maker](https://github.com/deba608/coverpage_maker)
- **Bugs and feature requests:** [GitHub Issues](https://github.com/deba608/coverpage_maker/issues)

## License

Released under the [MIT License](LICENSE). Copyright © 2026 Debashish Pradhan.
