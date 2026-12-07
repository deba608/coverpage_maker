import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getTemplate, type ResolvedTemplate } from '@/lib/templates/registry'
import { getLayout } from '@/lib/layouts/registry'
import { templateMetaSchema, valuesSchemaFor } from '@/lib/templates/schema'
import type { TemplateMeta } from '@/lib/templates/types'
import { buildHtml } from '@/lib/pdf/render'
import { getBrowser } from '@/lib/pdf/browser'

export const runtime = 'nodejs'
export const maxDuration = 60

const bodySchema = z.object({
  templateId: z.string().optional(),
  // Imported templates live only in the sender's browser, so their definition
  // travels with the request instead of a registry id.
  meta: z.unknown().optional(),
  values: z.record(z.string(), z.string()).optional(),
  // Bulk "one merged PDF": one page per entry, in order. Capped so a hostile
  // payload can't pin the lambda; 60 pages renders in a few seconds.
  rows: z.array(z.record(z.string(), z.string())).min(1).max(200).optional(),
}).refine((b) => b.values || b.rows, { message: 'values or rows is required' })

/**
 * ~3 MB ≈ an inline meta's ≤1 MB data-URI logo plus 200 bulk rows with slack.
 * Route handlers have no default JSON body limit; without this a hostile
 * multi-megabyte body pins the lambda's memory.
 */
const MAX_BODY_BYTES = 3_000_000

/**
 * Reads the body while enforcing the cap. Reading Content-Length first is not
 * enough on its own (chunked uploads omit it), so the stream is cancelled as
 * soon as the limit is crossed instead of being buffered in full first.
 */
async function readBodyCapped(request: Request, maxBytes: number): Promise<string | null> {
  const declared = Number(request.headers.get('content-length') ?? NaN)
  if (Number.isFinite(declared) && declared > maxBytes) return null
  if (!request.body) return ''

  const reader = request.body.getReader()
  const decoder = new TextDecoder()
  let received = 0
  let text = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      received += value.byteLength
      if (received > maxBytes) {
        await reader.cancel().catch(() => {})
        return null
      }
      text += decoder.decode(value, { stream: true })
    }
  } finally {
    reader.releaseLock()
  }
  return text + decoder.decode()
}

/** POST { templateId | meta, values } → application/pdf */
export async function POST(request: Request) {
  const raw = await readBodyCapped(request, MAX_BODY_BYTES)
  if (raw === null) {
    return NextResponse.json({ error: 'Request body too large' }, { status: 413 })
  }
  let json: unknown = null
  try {
    json = JSON.parse(raw)
  } catch {
    // falls through to the schema check, which rejects null bodies
  }
  const parsedBody = bodySchema.safeParse(json)
  if (!parsedBody.success) {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 })
  }
  const { templateId, meta, values, rows } = parsedBody.data

  let template: ResolvedTemplate | undefined
  if (templateId) {
    template = getTemplate(templateId)
    if (!template) {
      return NextResponse.json({ error: `Unknown template '${templateId}'` }, { status: 400 })
    }
  } else {
    // Inline meta is client input - full schema validation, and it must name a
    // shared layout ('custom' means arbitrary code, which a request cannot ship).
    const parsedMeta = templateMetaSchema.safeParse(meta)
    if (!parsedMeta.success) {
      return NextResponse.json({ error: 'Invalid template definition' }, { status: 400 })
    }
    const layout = parsedMeta.data.layout !== 'custom' ? getLayout(parsedMeta.data.layout) : undefined
    if (!layout) {
      return NextResponse.json({ error: 'Template must use a shared layout' }, { status: 400 })
    }
    template = { meta: parsedMeta.data as TemplateMeta, Component: layout.Component }
  }

  // Defence in depth: the UI disables download until required fields are
  // filled, but the route never trusts the client. Every value set - the
  // single one or each bulk row - passes the same validator.
  const valuesSchema = valuesSchemaFor(template.meta.fields)
  const sets: Record<string, string>[] = []
  for (const [i, v] of (rows ?? [values!]).entries()) {
    const parsed = valuesSchema.safeParse(v)
    if (!parsed.success) {
      const fields = [...new Set(parsed.error.issues.map((iss) => String(iss.path[0])))]
      const where = rows ? `row ${i + 1}: ` : ''
      return NextResponse.json(
        { error: `Invalid or missing fields: ${where}${fields.join(', ')}` },
        { status: 400 },
      )
    }
    sets.push(parsed.data as Record<string, string>)
  }
  const data = sets[0]

  try {
    const html = await buildHtml(template, rows ? sets : data)

    const browser = await getBrowser()
    const page = await browser.newPage()
    try {
      // 'load' is enough: the document is self-contained (inline CSS, data-URI
      // images), so there is no network activity to go idle.
      await page.setContent(html, { waitUntil: 'load' })
      // Data-URI fonts still decode asynchronously; print before this resolves
      // and text falls back to a default serif.
      await page.evaluateHandle('document.fonts.ready')
      // printBackground keeps borders and fills; without it they silently vanish.
      const pdf = await page.pdf({ format: 'A4', printBackground: true })

      const name = rows
        ? 'coverpages'
        : (data.name ?? 'coverpage').replace(/[^\w-]+/g, '_') || 'coverpage'
      return new NextResponse(Buffer.from(pdf), {
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="${name}.pdf"`,
        },
      })
    } finally {
      // Close the page, keep the browser for the next warm invocation.
      await page.close().catch(() => {})
    }
  } catch (err) {
    console.error('PDF render failed:', err)
    return NextResponse.json(
      { error: 'PDF generation failed. Use Ctrl+P on the preview as a fallback.' },
      { status: 500 },
    )
  }
}
