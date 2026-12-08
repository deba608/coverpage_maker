import type { WordEntries } from './wordContent'
import type { JSONContent } from '@tiptap/react'
import type { ReactNode, ReactElement } from 'react'

/**
 * The contract every coverpage template must satisfy.
 *
 * A template is *data*, not code: a JSON file naming a layout, its branding, and
 * the fields it collects. A layout is the React component that turns those into
 * an A4 page, written once and reused by many templates.
 *
 * Adding a template therefore means adding one JSON file (and a logo) - never
 * editing the form, the preview, the layout, or the render route.
 */

export type FieldType = 'text' | 'select' | 'number' | 'date'

/**
 * Where a field renders on the page. Layouts declare which slots they support;
 * the schema test rejects a template that uses one its layout does not.
 */
export type SlotId = 'title' | 'subtitle' | 'details' | 'left' | 'right'

export interface FieldDef {
  position?: { xMm: number; yMm: number }
  /** Key in the values object. Unique within a template. */
  key: string
  /** Input label, and - for `details` fields - the text left of the colon on the page. */
  label: string
  type: FieldType
  slot: SlotId
  required?: boolean
  /** Required when `type` is 'select'. */
  options?: string[]
  placeholder?: string
  /** Guards the layout against text that would overflow its box. */
  maxLength?: number
}

/** A line of the measured Word cover. `{fieldKey}` inserts a field value. */
export const textFonts = ['Arial', 'Times New Roman', 'Georgia', 'Garamond', 'Palatino Linotype', 'Verdana', 'Courier New'] as const

export interface TextFormat {
  typeface?: typeof textFonts[number]
  sizePt?: number
  color?: string
  highlight?: string
  bold?: boolean
  italic?: boolean
  underline?: boolean
  align?: 'left' | 'center' | 'right' | 'justify'
  textTransform?: 'uppercase' | 'lowercase' | 'capitalize' | 'none'
  letterSpacingEm?: number
  lineHeight?: number
}

export interface CoverLine extends TextFormat {
  /** Text with `{fieldKey}` tokens, e.g. `Roll No. {rollNo}`. */
  text: string
  /** Top of the line box in mm, measured from the source DOCX PDF. */
  yMm: number
  /** Left of the line box in mm. Default 25.4 (Word's 1in margin). */
  xMm?: number
  /** Wrap width in mm. Default 159.2 (A4 minus two 1in margins). */
  widthMm?: number
  sizePt: number
  /**
   * Typeface family key. `palatino` is only used by the Biotechnology sheet,
   * whose values are set in Palatino Linotype in the source.
   */
  font?: 'times' | 'palatino'
  /** Multiple of the font size used for wrapped lines. Default 1.25. */
  lineHeight?: number
  /** Letter spacing in mm. Default 0. */
  trackingMm?: number
}

/** A raster element at an exact page position (measured from the PDF). */
export interface CoverImage {
  /** `@logo` resolves to brand.logo; anything else is a /public path or data URI. */
  src: string
  xMm: number
  yMm: number
  widthMm: number
  heightMm: number
}

/** A user-inserted photo at an exact page position. */
export interface PageAttachment {
  id: string
  /** /public path or an image data URI. */
  src: string
  xMm: number
  yMm: number
  widthMm: number
  heightMm: number
}

/** A user-inserted free-form text box at an exact page position. */
export interface TextBox {
  id: string
  text: string
  xMm: number
  yMm: number
  widthMm: number
  heightMm: number
  sizePt?: number
  bold?: boolean
  italic?: boolean
  align?: 'left' | 'center' | 'right'
  color?: string
  fontFamily?: string
  borderColor?: string
  borderWidthPx?: number
  backgroundColor?: string
}

/** A rule (hairline or filled bar) under a heading. */
export interface CoverRule {
  xMm: number
  yMm: number
  widthMm: number
  heightMm: number
}

/**
 * The knobs a layout exposes to its templates.
 *
 * Deliberately small. A layout is allowed to be opinionated - if a template
 * needs a knob that isn't here, that is evidence it wants a different layout,
 * not a bigger config.
 */
export interface TextElementAdjustment extends TextFormat {
  xMm?: number
  yMm?: number
  sizePt?: number
  text?: string
}

export interface BrandConfig {
  wordEntries?: WordEntries
  fieldRows?: FieldDef[]
  textElements?: Record<string, TextElementAdjustment>
  /** 1–3 heading lines, rendered largest-first. */
  institution: string[]
  address?: string
  /** Path under /public, e.g. /templates/sambalpur-lab/seal.png */
  logo?: string
  /** Rendered logo width in millimetres. Default 55. */
  logoWidthMm?: number
  /** Horizontal alignment of the logo: 'left' | 'center' | 'right'. Default 'center'. */
  logoAlign?: 'left' | 'center' | 'right'
  /** Vertical position offset in millimetres (-40 to 40). Default 0. */
  logoOffsetYMm?: number
  /** Horizontal position offset in millimetres (-80 to 80). Default 0. */
  logoOffsetXMm?: number
  /** Document type label shown above the topic, e.g. "A Term Paper". */
  docType?: string
  /** Connector word between docType and topic, e.g. "on". Empty hides it. */
  docConnector?: string
  font: 'serif' | 'sans' | 'times' | 'garamond'
  border:
    | 'double'
    | 'single'
    | 'triple'
    | 'word-triple'
    | 'twisted'
    | 'dashed'
    | 'dotted'
    | 'thick-thin'
    | 'corner-accent'
    | 'none'
  /** Exact Word page border colour; falls back to accentColor. */
  borderColor?: string
  /** Border stroke width in mm (0.2-5). */
  borderWidthMm?: number
  /** Border corner radius in mm (0-20). */
  borderRadiusMm?: number
  /** Hex colour for rules and headings. Default #000. */
  accentColor?: string
  /** Heading above the details table. Default "Submitted By :-". Empty string hides it. */
  detailsHeading?: string
  /** Distance in mm from page edge to the outer border line. Default 14. */
  borderInsetMm?: number
  /** Institution heading font size in pt. Default 20. */
  institutionSizePt?: number
  /** Lab name / title font size in pt. Default 24. */
  titleSizePt?: number
  /** Details box font size in pt. Default 20. */
  detailsSizePt?: number
  /** Content top padding in mm (controls vertical position). Default 28. */
  contentTopMm?: number
  /**
   * Exact Word-cover geometry. When present, the `word-cover` layout renders
   * these measured positions instead of a flowing header/seal/footer stack.
   */
  coverLines?: CoverLine[]
  coverImages?: CoverImage[]
  coverRules?: CoverRule[]
  /** Photos inserted by the user, rendered above the template content. */
  attachments?: PageAttachment[]
  /** Free-form text boxes inserted by the user. */
  textBoxes?: TextBox[]
}

/**
 * `custom` means the template ships its own component instead of using a shared
 * layout. An escape hatch so one unusual design can never block the project -
 * reaching for it twice on similar pages means a new shared layout is the right
 * answer instead.
 */
export type LayoutId = 'classic-seal' | 'submission-page' | 'word-cover' | 'custom'

export interface TemplateMeta {
  id: string
  name: string
  description: string
  /** Path under /public, e.g. /templates/sambalpur-lab/thumb.png */
  thumbnail: string
  layout: LayoutId
  brand: BrandConfig
  fields: FieldDef[]
}

/** Form state: every field's current value, keyed by `FieldDef.key`. */
export type TemplateValues = Record<string, string>

export interface LayoutProps {
  editWord?: (key: string, source: string, fallback: ReactNode, content?: JSONContent) => ReactNode
  brand: BrandConfig
  fields: readonly FieldDef[]
  values: TemplateValues
  /**
   * True only in the on-screen preview: the layout then tags its editable
   * regions with data-zone attributes and its field values with
   * data-field-key, so the editor can offer click-to-edit and double-click
   * inline typing. Never set on the PDF path, which must stay a clean static
   * document.
   */
  interactive?: boolean
  positionHandles?: boolean
  /** Field key with a live inline editor (interactive mode only). */
  editingKey?: string | null
  /** Blur/Enter ends the edit; the trimmed text becomes the field value. */
  onCommitEdit?: (key: string, value: string) => void
  /** Escape abandons the edit; the previous value stays. */
  onCancelEdit?: () => void
  /** Brand text key being edited inline (e.g. "institution.0", "address"). */
  editingBrandKey?: string | null
  /** Commit an inline brand text edit. */
  onCommitBrandEdit?: (key: string, value: string) => void
  /** Cancel an inline brand text edit. */
  onCancelBrandEdit?: () => void
}

/**
 * A layout is a pure function of its props: no hooks, no browser APIs (it must
 * render on the server), no network requests. It renders exactly one
 * 210mm x 297mm root element.
 */
export type LayoutComponent = (props: LayoutProps) => ReactElement

/** Convenience: the fields assigned to one slot, in declaration order. */
export function fieldsInSlot(fields: readonly FieldDef[], slot: SlotId): FieldDef[] {
  return fields.filter((f) => !f.position && f.slot === slot)
}
