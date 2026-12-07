import 'server-only'
import { readFile } from 'node:fs/promises'
import { extname, join, sep } from 'node:path'
// Next refuses a static 'react-dom/server' import in app code (it assumes the
// SSR-inside-SSR footgun). This is the sanctioned escape: the .edge build
// carries the same legacy renderToStaticMarkup and is not blocked. Rendering a
// layout to a string here is the whole point - the string goes to Chromium,
// not to the response.
import { renderToStaticMarkup } from 'react-dom/server.edge'
import type { ResolvedTemplate } from '@/lib/templates/registry'
import type { TemplateValues } from '@/lib/templates/types'

/**
 * Layout CSS for the PDF path.
 *
 * In the app the CSS travels through the Next build; Chromium's setContent
 * sees none of that, so the raw file is read from disk and inlined. Paths are
 * listed here (not derived) so the file trace can include them on Vercel.
 */
const LAYOUT_CSS: Record<string, string> = {
  'classic-seal': 'lib/layouts/classic-seal/classic-seal.css',
  'submission-page': 'lib/layouts/submission-page/submission-page.css',
  'word-cover': 'lib/layouts/word-cover/word-cover.css',
}

/**
 * Fixed repo assets are read once per process - the lambda reuses the module
 * across warm invocations, and the preview path hits these on every render.
 * Failed reads evict their promise so a transient fs error can retry.
 */
const textCache = new Map<string, Promise<string>>()
const binaryCache = new Map<string, Promise<Buffer>>()

function readTextCached(relPath: string): Promise<string> {
  let p = textCache.get(relPath)
  if (!p) {
    // Turbopack would otherwise trace the whole repo for this dynamic read;
    // next.config.ts already lists the exact files the route needs.
    p = readFile(join(/*turbopackIgnore: true*/ process.cwd(), relPath), 'utf8').catch((err) => {
      textCache.delete(relPath)
      throw err
    })
    textCache.set(relPath, p)
  }
  return p
}

function readBinaryCached(relPath: string): Promise<Buffer> {
  // Same trace opt-out as readTextCached; next.config.ts lists the assets.
  return readBinaryPath(join(/*turbopackIgnore: true*/ process.cwd(), relPath))
}

function readBinaryPath(absPath: string): Promise<Buffer> {
  let p = binaryCache.get(absPath)
  if (!p) {
    p = readFile(absPath).catch((err) => {
      binaryCache.delete(absPath)
      throw err
    })
    binaryCache.set(absPath, p)
  }
  return p
}

/**
 * Self-hosted fonts, embedded as data URIs so the PDF's Chromium shapes text
 * with exactly the glyphs the preview used. The lambda has no MS fonts; without
 * this, 'Times New Roman' silently falls back and the geometry drifts.
 */
async function buildFontFaces(): Promise<string> {
  const faces = [
    { file: 'tinos-latin-400-normal.woff2', weight: 400 },
    { file: 'tinos-latin-700-normal.woff2', weight: 700 },
  ]
  const rules = await Promise.all(
    faces.map(async ({ file, weight }) => {
      const data = await readBinaryCached(join('public', 'fonts', file))
      return `@font-face {
  font-family: 'Tinos';
  src: url(data:font/woff2;base64,${data.toString('base64')}) format('woff2');
  font-weight: ${weight};
}`
    }),
  )
  return rules.join('\n')
}

let facesPromise: Promise<string> | undefined
function fontFaces(): Promise<string> {
  // The composed @font-face block is pure output of immutable files - build it once.
  return (facesPromise ??= buildFontFaces())
}

/** Logos are inlined as data URIs so Chromium never makes a network request. */
const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
}

const PUBLIC_ROOT = join(process.cwd(), 'public')

async function inlineLogo(logoPath: string | undefined): Promise<string | undefined> {
  if (!logoPath) return undefined
  // Imported templates already carry their logo inline.
  if (logoPath.startsWith('data:')) return logoPath
  // assetRef only checks the leading '/', so the read must be confined to
  // /public and a known image extension - otherwise a hostile inline meta
  // with logo: "/../../.env" would read arbitrary files into the PDF.
  const abs = join(PUBLIC_ROOT, logoPath)
  const mime = MIME_BY_EXT[extname(abs).toLowerCase()]
  if (!mime || !abs.startsWith(PUBLIC_ROOT + sep)) return undefined
  // Cached: bulk ZIPPED exports render up to 200 pages, each re-inlining the
  // same seal and cover art.
  const file = await readBinaryPath(abs)
  return `data:${mime};base64,${file.toString('base64')}`
}

/**
 * Renders a template to a self-contained HTML document: layout CSS in a
 * <style> tag, logo as a data URI, no external references at all. What
 * Chromium gets is exactly what the preview rendered, minus the app around it.
 */
export async function buildHtml(
  template: ResolvedTemplate,
  values: TemplateValues | TemplateValues[],
): Promise<string> {
  const { meta, Component } = template

  const cssPath = LAYOUT_CSS[meta.layout]
  const css = cssPath ? await readTextCached(cssPath) : ''

  const brand = { ...meta.brand, logo: await inlineLogo(meta.brand.logo) }

  // Static cover art (page seals, wordmark strips) must be inlined too: the
  // PDF document has no base URL, so a /public path would silently 404.
  if (brand.coverImages?.length) {
    brand.coverImages = await Promise.all(
      brand.coverImages.map(async (image) => ({
        ...image,
        src:
          image.src === '@logo'
            ? (brand.logo ?? '')
            : ((await inlineLogo(image.src)) ?? image.src),
      })),
    )
  }
  if (brand.attachments?.length) {
    brand.attachments = await Promise.all(
      brand.attachments.map(async (attachment) => ({
        ...attachment,
        src: (await inlineLogo(attachment.src)) ?? attachment.src,
      })),
    )
  }
  // Several value sets → several .cs-page roots in one document. Each root is
  // exactly 297mm tall, so Chromium paginates them 1:1 onto A4 pages - the
  // "whole class in one PDF" path costs one render, not N.
  const rows = Array.isArray(values) ? values : [values]
  const body = rows
    .map((v) => renderToStaticMarkup(Component({ brand, fields: meta.fields, values: v })))
    .join('')

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
  * { margin: 0; }
  @page { size: A4; margin: 0; }
  ${await fontFaces()}
  ${css}
</style>
</head>
<body>${body}</body>
</html>`
}
