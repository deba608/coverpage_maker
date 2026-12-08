import type {
  BrandConfig,
  CoverLine,
  FieldDef,
  LayoutId,
  PageAttachment,
  SlotId,
  TemplateMeta,
  TextBox,
  TextFormat,
} from '@/lib/templates/types'

/**
 * User tweaks layered over a template's brand config. Every key is optional -
 * only what the user actually changed is stored, so a template update still
 * shows through everywhere the user didn't override it.
 *
 * `logo` may be a data URI (uploaded in the browser); the render route already
 * accepts those on the inline-meta path.
 */
export type LineAdjustments = TextFormat & Partial<Pick<CoverLine, 'xMm' | 'yMm' | 'widthMm' | 'sizePt' | 'text'>>

/** Per-field edits layered over template pre-given or custom fields. */
export interface FieldOverride {
  label?: string
  placeholder?: string
  required?: boolean
  slot?: SlotId
}

export interface BrandOverrides {
  wordByTemplate?: Record<string, NonNullable<BrandConfig['wordEntries']>>
  elementsByTemplate?: Record<string, NonNullable<BrandConfig["textElements"]>>
  linesByTemplate?: Record<string, Record<number, LineAdjustments>>
  /**
   * Extra fields the user added to a template. They are appended to the
   * template's declared fields and never required, so a blank extra field
   * simply prints blank.
   */
  fieldsByTemplate?: Record<string, FieldDef[]>
  /** Edits to template pre-given or custom fields keyed by template id, then field key. */
  fieldEditsByTemplate?: Record<string, Record<string, FieldOverride>>
  /** Template fields the user chose to hide. */
  hiddenFieldsByTemplate?: Record<string, string[]>
  /** Photos inserted by the user, keyed by template. */
  attachmentsByTemplate?: Record<string, PageAttachment[]>
  /** Free-form text boxes inserted by the user, keyed by template. */
  textBoxesByTemplate?: Record<string, TextBox[]>
  border?: BrandConfig['border']
  borderColor?: string
  borderWidthMm?: number
  borderRadiusMm?: number
  font?: BrandConfig['font']
  accentColor?: string
  logoWidthMm?: number
  logoAlign?: BrandConfig['logoAlign']
  logoOffsetYMm?: number
  logoOffsetXMm?: number
  logo?: string
  /** Distance from page edge to outer border line in mm (2–40). Default 14. */
  borderInsetMm?: number
  institutionSizePt?: number
  titleSizePt?: number
  detailsSizePt?: number
  contentTopMm?: number
  institution?: string[]
  address?: string
  detailsHeading?: string
  docType?: string
  docConnector?: string
}

/** localStorage record: templateId → that template's overrides. */
export type OverridesByTemplate = Record<string, BrandOverrides>

export function hasOverrides(o: BrandOverrides | undefined): boolean {
  return !!o && Object.values(o).some((v) => v !== undefined)
}

/** Applies overrides to a template, returning a new meta the layout can render. */
export function applyOverrides(meta: TemplateMeta, o: BrandOverrides | undefined): TemplateMeta {
  if (!hasOverrides(o)) return meta
  const brand: BrandConfig = { ...meta.brand }
  if (o!.wordByTemplate?.[meta.id]) brand.wordEntries = { ...brand.wordEntries, ...o!.wordByTemplate[meta.id] }
  if (o!.border) brand.border = o!.border
  if (o!.borderColor) brand.borderColor = o!.borderColor
  if (o!.borderWidthMm !== undefined) brand.borderWidthMm = o!.borderWidthMm
  if (o!.borderRadiusMm !== undefined) brand.borderRadiusMm = o!.borderRadiusMm
  if (o!.font) {
    brand.font = o!.font
    brand.coverLines = brand.coverLines?.map(line => ({ ...line, font: undefined }))
  }
  const elements = o!.elementsByTemplate?.[meta.id]
  if (elements) brand.textElements = { ...brand.textElements, ...elements }
  if (o!.accentColor) brand.accentColor = o!.accentColor
  if (o!.logoWidthMm !== undefined) brand.logoWidthMm = o!.logoWidthMm
  if (o!.logoAlign !== undefined) brand.logoAlign = o!.logoAlign
  if (o!.logoOffsetYMm !== undefined) brand.logoOffsetYMm = o!.logoOffsetYMm
  if (o!.logoOffsetXMm !== undefined) brand.logoOffsetXMm = o!.logoOffsetXMm
  if (o!.logo) brand.logo = o!.logo
  if (o!.borderInsetMm !== undefined) brand.borderInsetMm = o!.borderInsetMm
  if (o!.institutionSizePt !== undefined) brand.institutionSizePt = o!.institutionSizePt
  if (o!.titleSizePt !== undefined) brand.titleSizePt = o!.titleSizePt
  if (o!.detailsSizePt !== undefined) brand.detailsSizePt = o!.detailsSizePt
  if (o!.contentTopMm !== undefined) brand.contentTopMm = o!.contentTopMm
  if (o!.institution) brand.institution = o!.institution
  if (o!.address !== undefined) brand.address = o!.address
  if (o!.detailsHeading !== undefined) brand.detailsHeading = o!.detailsHeading
  if (o!.docType !== undefined) brand.docType = o!.docType
  if (o!.docConnector !== undefined) brand.docConnector = o!.docConnector
  const lines = o!.linesByTemplate?.[meta.id]
  if (lines && brand.coverLines) {
    brand.coverLines = brand.coverLines.map((line, i) => ({ ...line, ...lines[i] }))
  }
  const attachments = o!.attachmentsByTemplate?.[meta.id]
  if (attachments) brand.attachments = attachments
  const textBoxes = o!.textBoxesByTemplate?.[meta.id]
  if (textBoxes) brand.textBoxes = textBoxes

  const fieldEdits = o!.fieldEditsByTemplate?.[meta.id]
  const withEdits = (field: FieldDef): FieldDef => {
    const patch = fieldEdits?.[field.key]
    if (!patch) return field
    return {
      ...field,
      ...(patch.label !== undefined && patch.label.trim() ? { label: patch.label } : {}),
      ...(patch.placeholder !== undefined ? { placeholder: patch.placeholder } : {}),
      ...(patch.required !== undefined ? { required: patch.required } : {}),
      ...(patch.slot !== undefined ? { slot: patch.slot } : {}),
    }
  }

  const hidden = new Set(o!.hiddenFieldsByTemplate?.[meta.id] ?? [])
  const extraFields = (o!.fieldsByTemplate?.[meta.id] ?? [])
    .filter((field) => !hidden.has(field.key))
    .map(withEdits)
  const fields =
    hidden.size === 0 && extraFields.length === 0 && !fieldEdits
      ? meta.fields
      : [...meta.fields.filter((field) => !hidden.has(field.key)).map(withEdits), ...extraFields]

  return { ...meta, brand, fields }
}

/**
 * Where an extra field can be placed for each layout. Only positions a layout
 * actually renders are offered - adding a second title field would be accepted
 * by the schema but silently ignored by the page.
 */
export const EXTRA_FIELD_SLOTS: Partial<
  Record<LayoutId, readonly { id: SlotId; label: string }[]>
> = {
  'classic-seal': [{ id: 'details', label: 'Details list' }],
  'submission-page': [
    { id: 'left', label: 'Left column' },
    { id: 'right', label: 'Right column' },
  ],
  // Word-cover fields print where a `{fieldKey}` token appears in a line.
  'word-cover': [{ id: 'details', label: 'Cover line' }],
}

/** Turns a human label into a stable, unique field key. */
export function customFieldKey(label: string, existing: Iterable<string>): string {
  const base =
    label
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'field'
  const taken = new Set(existing)
  if (!taken.has(base)) return base
  let n = 2
  while (taken.has(`${base}-${n}`)) n += 1
  return `${base}-${n}`
}

export interface DecodedImage {
  /** PNG data URI, at most 1MB so the render route accepts it. */
  src: string
  /** Natural pixel size after downscaling - used to keep the aspect ratio. */
  width: number
  height: number
}

/**
 * Reads an uploaded image, downscales it to fit maxPx, and returns a PNG data
 * URI small enough for the render route's 1MB asset cap. Rejects on anything
 * that isn't a decodable image.
 */
export function fileToImageDataUri(file: File, maxPx = 800): Promise<DecodedImage> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      const scale = Math.min(1, maxPx / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(img.width * scale))
      canvas.height = Math.max(1, Math.round(img.height * scale))
      const ctx = canvas.getContext('2d')
      if (!ctx) return reject(new Error('Canvas unavailable'))
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      const uri = canvas.toDataURL('image/png')
      if (uri.length > 1_000_000) {
        return reject(
          new Error('That image is too detailed even after resizing - try a simpler image'),
        )
      }
      resolve({ src: uri, width: canvas.width, height: canvas.height })
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('That file is not a readable image'))
    }
    img.src = url
  })
}

export async function fileToLogoDataUri(file: File, maxPx = 800): Promise<string> {
  return (await fileToImageDataUri(file, maxPx)).src
}
