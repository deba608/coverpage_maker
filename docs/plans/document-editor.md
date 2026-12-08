# Rich document editor integration

Add a Documents section to the Next.js App Router project. Documents belong to the current browser profile and are stored as TipTap JSON. Existing coverpage templates use their own controls and PDF route.

## Implementation

1. Add `/docs` and `/docs/[id]` pages, a document list, client editor and toolbar under `components/`.
2. Add TipTap React, ProseMirror, StarterKit, text alignment, tables, highlight and image extensions. Use StarterKit for inline formatting, H1–H3, lists, blockquotes and history.
3. Implement browser storage and save handling under `lib/documents/`. Save dirty documents every 30 seconds and on Ctrl+S or Cmd+S. Report write failures and document conflicts.
4. Add a navbar link and scoped editor styles using existing Tailwind tokens. Insert images by URL.
5. Test storage, autosave, shortcuts and reopening. Run typecheck, tests, lint and a production build, then check the browser workflow.

## Scope

The current backend renders coverpage PDFs. Document saving requires no server endpoint, authentication or migrations. Real-time collaboration and document exports require separate approval.
