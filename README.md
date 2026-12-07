# Coverpage Maker

A web app for generating university and college assignment cover pages as PDF. Pick a template, fill in your details, and download a print-ready A4 PDF — or bulk-generate cover pages for an entire class from a CSV or Excel file.

## Features

- **9 built-in templates** — SUIIT Lab Record, Political Science, B.Ed–M.Ed, Biotechnology, Economics, Education, Environmental Science, History, IDC Economics
- **Live A4 preview** — edits update instantly; the preview is geometrically identical to the final PDF
- **Inline editing** — click text on the preview to edit it directly; drag elements to reposition; add text boxes, photos, and custom fields
- **Rich text formatting** — font family, size, bold, italic, underline, text color, highlight, alignment
- **Import your own template** — drop a PDF cover page and the app extracts the college name, seal, and form fields automatically
- **Bulk generation** — upload a CSV/Excel class list to produce a merged PDF or a ZIP of individual cover pages (up to 200 pages)
- **Share templates** — share a custom template via link (the definition rides in the URL fragment, nothing is uploaded)
- **Customize branding** — override institution name, address, seal, colors, and layout per template
- **Backup & restore** — export all templates, overrides, and form values as a JSON file
- **Print fallback** — Ctrl+P prints the preview as a full A4 sheet if the PDF API is unavailable
- **Share button** — share the app via native share sheet (mobile) or copy link (desktop)

## Tech stack

- [Next.js](https://nextjs.org) 16 with Turbopack
- [React](https://react.dev) 19
- [Tailwind CSS](https://tailwindcss.com) 4
- [Tiptap](https://tiptap.dev) for rich text editing
- [Puppeteer](https://pptr.dev) + [@sparticuz/chromium](https://github.com/nicolo-ribaudo/chromium) for server-side PDF rendering
- [Zod](https://zod.dev) for schema validation
- [Vitest](https://vitest.dev) for testing

## Getting started

\`\`\`powershell
npm install
npm run dev
\`\`\`

Open [http://localhost:3000](http://localhost:3000).

## Scripts

| Command | Description |
|---------|-------------|
| \`npm run dev\` | Start development server |
| \`npm run build\` | Production build |
| \`npm run start\` | Start production server |
| \`npm run lint\` | Run ESLint |
| \`npm test\` | Run unit tests |
| \`npm run test:watch\` | Run tests in watch mode |
| \`npm run test:e2e\` | Run end-to-end checks |
| \`npm run test:visual\` | Run visual regression checks |
| \`npm run typecheck\` | TypeScript type checking |

## Project structure

\`\`\`
app/              Next.js app router pages and API routes
  api/render/     PDF rendering endpoint (Puppeteer)
  import/         Template import page
components/       React components (App, Navbar, Preview, etc.)
lib/
  templates/      Template definitions, types, and registry
  layouts/        Layout components (ClassicSeal, SubmissionPage, WordCover)
  bulk/           CSV parsing and ZIP generation for bulk mode
  import/         PDF import and classification
  pdf/            PDF rendering logic
public/
  templates/      Template assets (seals, logos, thumbnails)
  fonts/          Embedded fonts (Tinos)
\`\`\`

## License

Private.
