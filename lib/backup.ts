'use client'

import { wordEntriesSchema } from './templates/wordContent'
import { z } from 'zod'
import type { TemplateMeta, TemplateValues } from '@/lib/templates/types'
import {
  fieldDefSchema,
  pageAttachmentSchema,
  templateMetaSchema,
  textBoxSchema,
} from '@/lib/templates/schema'
import { listCustomTemplates, saveCustomTemplate } from '@/lib/import/storage'
import type { BrandOverrides } from '@/lib/customize'

/**
 * Everything this browser knows, as one portable JSON file: imported
 * templates, per-template customizations, and the form values. Lets a user
 * move machines or survive a cleared localStorage.
 */

const backupSchema = z.object({
  app: z.literal('coverpage-maker'),
  version: z.literal(1),
  customTemplates: z.array(z.unknown()),
  // Shapes are checked per entry by sanitizeOverrides; a single bad value must
  // not reject the whole file.
  overrides: z.record(z.string(), z.unknown()).optional(),
  values: z.record(z.string(), z.unknown()).optional(),
})

export function buildBackup(overrides: BrandOverrides, values: TemplateValues): Blob {
  const payload = {
    app: 'coverpage-maker',
    version: 1,
    customTemplates: listCustomTemplates(),
    overrides: { __shared__: overrides },
    values,
  }
  return new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
}

export interface RestoredBackup {
  templates: TemplateMeta[]
  /** Templates that parsed but could not be written to browser storage. */
  failedSaves: number
  overrides: BrandOverrides
  values: TemplateValues
}

const isString = (v: unknown): v is string => typeof v === 'string'
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isStringArray = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((item) => isString(item))
const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const isRecordOfObjects = (v: unknown): v is Record<string, Record<string, unknown>> =>
  isPlainObject(v) && Object.values(v).every(isPlainObject)

const STRING_OVERRIDES = [
  'border',
  'borderColor',
  'accentColor',
  'font',
  'logo',
  'logoAlign',
  'address',
  'detailsHeading',
  'docType',
  'docConnector',
] as const

const NUMBER_OVERRIDES = [
  'borderWidthMm',
  'borderRadiusMm',
  'logoWidthMm',
  'logoOffsetYMm',
  'logoOffsetXMm',
  'borderInsetMm',
  'institutionSizePt',
  'titleSizePt',
  'detailsSizePt',
  'contentTopMm',
] as const

/** Keeps the entries of a per-template map whose items parse, dropping the rest. */
function pickArrays<T>(raw: unknown, schema: z.ZodType<T>): Record<string, T[]> | undefined {
  if (!isPlainObject(raw)) return undefined
  const out: Record<string, T[]> = {}
  for (const [templateId, list] of Object.entries(raw)) {
    if (!Array.isArray(list)) continue
    const items = list.flatMap((item) => {
      const parsed = schema.safeParse(item)
      return parsed.success ? [parsed.data] : []
    })
    if (items.length > 0) out[templateId] = items
  }
  return Object.keys(out).length > 0 ? out : undefined
}

/**
 * A backup is user-editable JSON, so overrides are checked by shape before
 * they reach React state. A wrong type is not harmless here: `institution` as
 * a string crashes the layout's `.map`, and bad geometry would make the render
 * route reject the whole PDF. Unknown keys and invalid entries are dropped -
 * restoring most of a backup beats refusing all of it.
 */
function sanitizeOverrides(raw: unknown): BrandOverrides {
  if (!isPlainObject(raw)) return {}
  const out: Record<string, unknown> = {}
  for (const key of STRING_OVERRIDES) if (isString(raw[key])) out[key] = raw[key]
  for (const key of NUMBER_OVERRIDES) if (isNumber(raw[key])) out[key] = raw[key]
  if (isStringArray(raw.institution)) out.institution = raw.institution
  if (isRecordOfObjects(raw.elementsByTemplate)) out.elementsByTemplate = raw.elementsByTemplate
  if (isRecordOfObjects(raw.linesByTemplate)) out.linesByTemplate = raw.linesByTemplate
  const words = z.record(z.string(), wordEntriesSchema).safeParse(raw.wordByTemplate)
  if (words.success) out.wordByTemplate = words.data
  const fieldEditsSchema = z.record(
    z.string(),
    z.record(
      z.string(),
      z.object({
        label: z.string().min(1).max(80).optional(),
        placeholder: z.string().max(200).optional(),
        required: z.boolean().optional(),
        slot: z.enum(['title', 'subtitle', 'details', 'left', 'right']).optional(),
      }),
    ),
  )
  const fieldEdits = fieldEditsSchema.safeParse(raw.fieldEditsByTemplate)
  if (fieldEdits.success) out.fieldEditsByTemplate = fieldEdits.data
  const fields = pickArrays(raw.fieldsByTemplate, fieldDefSchema)
  if (fields) out.fieldsByTemplate = fields
  const hidden = pickArrays(raw.hiddenFieldsByTemplate, z.string().min(1))
  if (hidden) out.hiddenFieldsByTemplate = hidden
  const attachments = pickArrays(raw.attachmentsByTemplate, pageAttachmentSchema)
  if (attachments) out.attachmentsByTemplate = attachments
  const textBoxes = pickArrays(raw.textBoxesByTemplate, textBoxSchema)
  if (textBoxes) out.textBoxesByTemplate = textBoxes
  return out as BrandOverrides
}

/**
 * Validates and applies a backup file. Templates are re-validated one by one -
 * a hand-edited or truncated entry is skipped, not fatal. Returns what was
 * restored so the caller can merge it into React state.
 */
export function restoreBackup(text: string): RestoredBackup {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    throw new Error('That file is not valid JSON - is it a Coverpage Maker backup?')
  }
  const parsed = backupSchema.safeParse(json)
  if (!parsed.success) throw new Error('Not a Coverpage Maker backup file')

  const templates: TemplateMeta[] = []
  let failedSaves = 0
  for (const raw of parsed.data.customTemplates) {
    const t = templateMetaSchema.safeParse(raw)
    if (t.success && saveCustomTemplate(t.data as TemplateMeta)) {
      templates.push(t.data as TemplateMeta)
    } else if (t.success) {
      failedSaves++
    }
  }
  const rawOverrides = parsed.data.overrides ?? {}
  // v1 backups stored per-template overrides; v2 stores under __shared__.
  // Merge all entries into one shared set (last wins on conflict).
  let merged: BrandOverrides = {}
  for (const val of Object.values(rawOverrides)) {
    merged = { ...merged, ...sanitizeOverrides(val) }
  }
  const values: TemplateValues = {}
  for (const [key, val] of Object.entries(parsed.data.values ?? {})) {
    if (isString(val)) values[key] = val
  }
  return { templates, failedSaves, overrides: merged, values }
}
