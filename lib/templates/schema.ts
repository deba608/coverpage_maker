import { z } from 'zod'
import { wordEntriesSchema } from './wordContent'
import { textFonts } from './types'

/**
 * Runtime mirror of the interfaces in ./types.ts.
 *
 * Two jobs: validating template.json files in CI (so a hand-written template
 * fails the build rather than the page), and validating the values posted to
 * /api/render (so the render route never trusts the client).
 *
 * The first job is what makes JSON-only template authoring safe.
 */

export const slotIdSchema = z.enum(['title', 'subtitle', 'details', 'left', 'right'])

export const fieldDefSchema = z
  .object({
    key: z.string().min(1),
    label: z.string().min(1),
    type: z.enum(['text', 'select', 'number', 'date']),
    slot: slotIdSchema,
    position: z.object({ xMm: z.number().min(0).max(210), yMm: z.number().min(0).max(297) }).optional(),
    required: z.boolean().optional(),
    options: z.array(z.string().min(1)).min(1).optional(),
    placeholder: z.string().optional(),
    maxLength: z.number().int().positive().optional(),
  })
  .refine((f) => f.type !== 'select' || (f.options?.length ?? 0) > 0, {
    message: "a field of type 'select' must define options",
    path: ['options'],
  })

/**
 * Repo templates reference assets under /public; imported templates carry them
 * inline as data URIs (they live in the user's browser, not the repo). The cap
 * keeps a hostile payload from inflating the render lambda's memory.
 */
const assetRef = z
  .string()
  .max(1_000_000)
  .refine(
    (s) => s.startsWith('/') || /^data:image\/(png|jpeg|webp);base64,/.test(s),
    'must be a /public path or a png/jpeg/webp data URI',
  )

const textFormat = {
  typeface: z.enum(textFonts).optional(),
  color: z.string().regex(/^#[a-f0-9]{6}$/i).optional(),
  highlight: z.union([z.literal('transparent'), z.string().regex(/^#[a-f0-9]{6}$/i)]).optional(),
  underline: z.boolean().optional(),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  align: z.enum(['left', 'center', 'right', 'justify']).optional(),
}

export const coverLineSchema = z.object({
  ...textFormat,
  text: z.string().min(1).max(300),
  yMm: z.number().min(0).max(300),
  xMm: z.number().min(0).max(210).optional(),
  widthMm: z.number().positive().max(210).optional(),
  sizePt: z.number().min(4).max(72),
  font: z.enum(['times', 'palatino']).optional(),
  lineHeight: z.number().min(0.8).max(4).optional(),
  trackingMm: z.number().min(-2).max(5).optional(),
})

export const coverImageSchema = z.object({
  src: z
    .string()
    .max(1_000_000)
    .refine(
      (s) =>
        s === '@logo' ||
        s.startsWith('/') ||
        /^data:image\/(png|jpeg|webp);base64,/.test(s),
      "must be '@logo', a /public path, or a png/jpeg/webp data URI",
    ),
  xMm: z.number().min(-50).max(260),
  yMm: z.number().min(-50).max(300),
  widthMm: z.number().positive().max(210),
  heightMm: z.number().positive().max(297),
})

export const coverRuleSchema = z.object({
  xMm: z.number().min(0).max(210),
  yMm: z.number().min(0).max(297),
  widthMm: z.number().positive().max(210),
  heightMm: z.number().positive().max(20),
})

export const pageAttachmentSchema = coverImageSchema.extend({
  id: z.string().min(1).max(60),
})

const hexColor = z.string().regex(/^#[a-f0-9]{6}$/i, 'must be a 6-digit hex colour')

/**
 * User-inserted text boxes. They are created in the browser but still need a
 * schema entry: zod strips unknown keys, so without this the inline-meta path
 * to /api/render (and share links) would silently drop every text box from
 * the PDF. Bounds mirror what the editor can produce.
 */
export const textBoxSchema = z.object({
  ...textFormat,
  id: z.string().min(1).max(60).regex(/^[a-z0-9-]+$/i, 'id must be kebab-case'),
  text: z.string().max(300),
  xMm: z.number().min(-50).max(260),
  yMm: z.number().min(-50).max(297),
  widthMm: z.number().min(5).max(210),
  heightMm: z.number().min(5).max(297),
  sizePt: z.number().min(4).max(72).optional(),
  textTransform: z.enum(['none', 'uppercase', 'lowercase', 'capitalize']).optional(),
  letterSpacingEm: z.number().min(-0.1).max(0.5).optional(),
  lineHeight: z.number().min(0.8).max(3).optional(),
  fontFamily: z.enum(['times', 'serif', 'sans', 'garamond']).optional(),
  borderColor: hexColor.optional(),
  borderWidthPx: z.number().int().min(0).max(8).optional(),
  backgroundColor: z.union([z.literal('transparent'), hexColor]).optional(),
})

export const brandConfigSchema = z.object({
  wordEntries: wordEntriesSchema.optional(),
  fieldRows: z.array(fieldDefSchema).optional(),
  textElements: z.record(z.string(), z.object({
    ...textFormat,
    xMm: z.number().min(-210).max(210).optional(),
    yMm: z.number().min(-297).max(297).optional(),
    sizePt: z.number().min(4).max(72).optional(),
    text: z.string().max(300).optional(),
  })).optional(),
  institution: z.array(z.string().min(1).max(80)).min(1).max(3),
  address: z.string().max(120).optional(),
  logo: assetRef.optional(),
  logoWidthMm: z.number().positive().max(200).optional(),
  logoAlign: z.enum(['left', 'center', 'right']).optional(),
  logoOffsetYMm: z.number().min(-297).max(297).optional(),
  logoOffsetXMm: z.number().min(-210).max(210).optional(),
  docType: z.string().max(60).optional(),
  docConnector: z.string().max(20).optional(),
  font: z.enum(['serif', 'sans', 'times', 'garamond']),
  border: z.enum([
    'double',
    'single',
    'triple',
    'word-triple',
    'twisted',
    'dashed',
    'dotted',
    'thick-thin',
    'corner-accent',
    'none',
  ]),
  borderColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'borderColor must be a 6-digit hex colour')
    .optional(),
  borderWidthMm: z.number().min(0.2).max(5).optional(),
  borderRadiusMm: z.number().min(0).max(20).optional(),
  accentColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'accentColor must be a 6-digit hex colour')
    .optional(),
  detailsHeading: z.string().max(60).optional(),
  borderInsetMm: z.number().min(2).max(40).optional(),
  institutionSizePt: z.number().min(8).max(40).optional(),
  titleSizePt: z.number().min(8).max(48).optional(),
  detailsSizePt: z.number().min(8).max(36).optional(),
  contentTopMm: z.number().min(5).max(80).optional(),
  coverLines: z.array(coverLineSchema).min(1).max(80).optional(),
  coverImages: z.array(coverImageSchema).max(12).optional(),
  coverRules: z.array(coverRuleSchema).max(12).optional(),
  attachments: z.array(pageAttachmentSchema).max(20).optional(),
  textBoxes: z.array(textBoxSchema).max(50).optional(),
})

export const layoutIdSchema = z.enum([
  'classic-seal',
  'submission-page',
  'word-cover',
  'custom',
])

export const templateMetaSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/, 'id must be lowercase kebab-case'),
    name: z.string().min(1),
    description: z.string().min(1),
    thumbnail: assetRef,
    layout: layoutIdSchema,
    brand: brandConfigSchema,
    fields: z.array(fieldDefSchema),
  })
  .refine((t) => new Set(t.fields.map((f) => f.key)).size === t.fields.length, {
    message: 'field keys must be unique within a template',
    path: ['fields'],
  })
  .refine((t) => t.fields.filter((f) => f.slot === 'title').length <= 1, {
    message: "the 'title' slot holds at most one field",
    path: ['fields'],
  })
  .refine((t) => t.fields.filter((f) => f.slot === 'subtitle').length <= 3, {
    message: "the 'subtitle' slot holds at most three fields",
    path: ['fields'],
  })

export type ParsedFieldDef = z.infer<typeof fieldDefSchema>

/**
 * Builds a validator for one template's submitted values.
 *
 * Required fields must be non-empty; select fields must hold one of their
 * declared options; everything is trimmed and length-capped so a careless or
 * hostile value can never break the page geometry.
 */
export function valuesSchemaFor(fields: readonly ParsedFieldDef[]) {
  const shape: Record<string, z.ZodTypeAny> = {}

  for (const field of fields) {
    const base: z.ZodTypeAny =
      field.type === 'select' && field.options
        ? z.enum(field.options as [string, ...string[]])
        : z.string().trim().max(field.maxLength ?? 200)

    shape[field.key] = field.required
      ? field.type === 'select'
        ? base
        : (base as z.ZodString).min(1, `${field.label} is required`)
      : base.optional().or(z.literal(''))
  }

  // Unknown keys are dropped rather than rejected, so a stale client that still
  // posts a removed field keeps working.
  return z.object(shape).strip()
}
