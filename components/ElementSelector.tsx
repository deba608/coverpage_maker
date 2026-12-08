'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { RulerToggleButton, TextToolbar, useSelectedFormats } from './TextToolbar'
import type {
  BrandConfig,
  FieldDef,
  FieldType,
  PageAttachment,
  TemplateMeta,
  TextBox,
  TextFormat,
} from '@/lib/templates/types'
import type { LayoutTab } from '@/lib/layouts/registry'
import type { BrandOverrides, LineAdjustments } from '@/lib/customize'
import { customFieldKey, EXTRA_FIELD_SLOTS, fileToImageDataUri } from '@/lib/customize'

type ZoneId = string

const A4_WIDTH_PX = 794

/** Kept in sync with textBoxes' .max() in lib/templates/schema.ts. */
const MAX_TEXT_BOXES = 50

/** Millimetres moved per arrow-key press on a preview handle. */
const KEY_NUDGE_MM = 0.5
const KEY_NUDGE_SHIFT_MM = 5

/**
 * Stable unique id for user-inserted content. Kept outside the component so
 * React never sees Date.now/Math.random as calls made during render.
 */
function nextContentId(prefix: 'photo' | 'tb'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

const FONT_OPTIONS: BrandConfig['font'][] = ['times', 'serif', 'garamond', 'sans']
const FONT_LABELS: Record<BrandConfig['font'], string> = {
  times: 'Times New Roman', serif: 'Serif', garamond: 'Garamond', sans: 'Sans-serif',
}
const BORDER_OPTIONS: BrandConfig['border'][] = [
  'double',
  'single',
  'triple',
  'word-triple',
  'twisted',
  'thick-thin',
  'corner-accent',
  'dashed',
  'dotted',
  'none',
]
const BORDER_LABELS: Record<BrandConfig['border'], string> = {
  double: 'Double line',
  single: 'Single line',
  triple: 'Triple line',
  'word-triple': 'Word triple line',
  twisted: 'Word twisted line',
  'thick-thin': 'Thick & thin',
  'corner-accent': 'Corner brackets',
  dashed: 'Dashed',
  dotted: 'Dotted',
  none: 'No border',
}

export type EditorMode = 'text' | 'position' | 'page'

interface Props {
  templateId: string
  activeWordKey?: string | null
  onSelectWord?: (key: string | null) => void
  editorMode: EditorMode
  onModeChange: (mode: EditorMode) => void
  brand: BrandConfig
  overrides: BrandOverrides
  onChange: (next: BrandOverrides, continueDrag?: boolean) => void
  children: React.ReactNode
  tabs?: readonly LayoutTab[]
  onRequestEdit?: (key: string) => void
  onRequestBrandEdit?: (key: string) => void
  scale: number
  onUndo?: () => void
  onRedo?: () => void
  canUndo?: boolean
  canRedo?: boolean
  /** Template definition (not overrides) - powers the toolbar's field tools. */
  meta?: TemplateMeta
}

type ExtraFieldType = Extract<FieldType, 'text' | 'number' | 'date'>

const FIELD_TYPE_LABELS: Record<ExtraFieldType, string> = {
  text: 'Text',
  number: 'Number',
  date: 'Date',
}

/* ── tiny reusable controls ── */

function Row({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap items-center gap-3">{children}</div>
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-0.5">
      <span className="text-[10px] font-medium uppercase tracking-wide text-pencil">{label}</span>
      {children}
    </label>
  )
}

function NumInput({
  value, min, max, step = 1, unit = '', onChange,
}: {
  value: number; min: number; max: number; step?: number; unit?: string
  onChange: (v: number) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <div className="flex items-center gap-1">
      <input
        type="number"
        min={min} max={max} step={step}
        value={draft ?? String(value)}
        onChange={(e) => {
          setDraft(e.target.value)
          const n = Number(e.target.value)
          if (e.target.value.trim() !== '' && Number.isFinite(n)) {
            onChange(Math.max(min, Math.min(max, n)))
          }
        }}
        onBlur={() => setDraft(null)}
        className="w-14 rounded border border-rule bg-sheet px-1.5 py-1 text-xs text-ink tabular-nums"
      />
      {unit && <span className="text-[10px] text-pencil">{unit}</span>}
    </div>
  )
}

function SelInput<T extends string>({
  value, options, labels, width = 'w-28', onChange,
}: {
  value: T; options: T[]; labels: Record<T, string>; width?: string
  onChange: (v: T) => void
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as T)}
      className={`${width} rounded border border-rule bg-sheet px-1.5 py-1 text-xs text-ink`}
    >
      {options.map((o) => <option key={o} value={o}>{labels[o]}</option>)}
    </select>
  )
}

function ColorInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <input
      type="color" value={value} onChange={(e) => onChange(e.target.value)}
      className="h-7 w-7 cursor-pointer rounded border border-rule bg-sheet p-0.5"
      title={value.toUpperCase()}
    />
  )
}

function TextInput({
  value, placeholder, onChange,
}: {
  value: string; placeholder?: string
  onChange: (v: string) => void
}) {
  return (
    <input
      type="text"
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      className="w-full rounded border border-rule bg-sheet px-1.5 py-1 text-xs text-ink"
    />
  )
}

/* ── floating popover ── */

function ToolButton({
  label, pressed, disabled, onClick, children, showLabel = false,
}: {
  label: string
  pressed?: boolean
  disabled?: boolean
  onClick?: () => void
  children: React.ReactNode
  showLabel?: boolean
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      data-show-label={showLabel || undefined}
      className={`flex h-6 items-center justify-center transition-colors enabled:hover:bg-rule/25 enabled:hover:text-ink disabled:cursor-not-allowed disabled:opacity-30 ${
        showLabel ? 'gap-1 px-1.5 text-[11px] font-medium whitespace-nowrap' : 'w-[26px]'
      } ${pressed ? 'bg-ink text-sheet' : 'text-pencil'}`}
    >
      {children}
      {showLabel && <span>{label}</span>}
    </button>
  )
}

function ToolDivider() {
  return <span className="h-4 w-px bg-rule" aria-hidden="true" />
}

function LineText({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  return <input className="field-input" maxLength={300} value={draft ?? value}
    onChange={e => {
      setDraft(e.target.value)
      if (e.target.value.trim()) onChange(e.target.value)
    }}
    onBlur={() => setDraft(null)} />
}

interface PopoverState {
  zone: ZoneId
  lineIndex?: number
  editLineText?: boolean
  elementKey?: string
  sizePt?: number
  topPx: number
  leftPx: number
  placement: 'bottom' | 'top'
}

export function ElementSelector({
  templateId, editorMode, onModeChange, activeWordKey, onSelectWord,
  brand,
  overrides,
  onChange,
  children,
  tabs = [],
  onRequestEdit,
  onRequestBrandEdit,
  scale,
  onUndo,
  onRedo,
  canUndo = false,
  canRedo = false,
  meta,
}: Props) {
  const [popover, setPopover] = useState<PopoverState | null>(null)
  const pageRef = useRef<HTMLDivElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const photoInputRef = useRef<HTMLInputElement>(null)

  const [tool, setTool] = useState<'add-field' | 'remove-field' | null>(null)
  const [newFieldLabel, setNewFieldLabel] = useState('')
  const [newFieldType, setNewFieldType] = useState<ExtraFieldType>('text')
  type FieldTarget = { key: string; line?: number; offset?: number }
  const [fieldTarget, setFieldTarget] = useState<FieldTarget>()
  const [placement, setPlacement] = useState<FieldDef['position']>()
  const [contentError, setContentError] = useState<string | null>(null)

  const [addingTextBox, setAddingTextBox] = useState(false)
  const [editingTextBoxIndex, setEditingTextBoxIndex] = useState<number | null>(null)
  useEffect(() => {
    const nodes = pageRef.current?.querySelectorAll<HTMLElement>(selectionSelector)
    nodes?.forEach((el) => {
      let active = false
      if (editorMode === 'position' && popover) {
        if (popover.elementKey && el.dataset.element === popover.elementKey) active = true
        else if (popover.lineIndex !== undefined && Number(el.dataset.lineIndex) === popover.lineIndex) active = true
        else if (popover.zone === 'seal' && el.dataset.nudge === 'logo-move') active = true
      }
      el.toggleAttribute('data-position-active', active)
    })
    return () => nodes?.forEach((el) => el.removeAttribute('data-position-active'))
  }, [editorMode, popover, children])

  useEffect(() => {
    const nodes = pageRef.current?.querySelectorAll<HTMLElement>('[data-textbox]')
    nodes?.forEach((el) => {
      const active = editingTextBoxIndex !== null && Number(el.dataset.textbox) === editingTextBoxIndex
      el.toggleAttribute('data-textbox-editing', active)
    })
    return () => nodes?.forEach((el) => el.removeAttribute('data-textbox-editing'))
  }, [editingTextBoxIndex, children])

  const [freshFieldKey, setFreshFieldKey] = useState<string | null>(null)
  const freshFieldOpenedWord = useRef(false)
  useEffect(() => {
    if (!freshFieldKey) {
      freshFieldOpenedWord.current = false
      return
    }
    if (activeWordKey === `field:${freshFieldKey}`) {
      freshFieldOpenedWord.current = true
    } else if (freshFieldOpenedWord.current) {
      freshFieldOpenedWord.current = false
      // Clear after the user finishes editing the newly added field in Word mode.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFreshFieldKey(null)
    }
  }, [activeWordKey, freshFieldKey])
  useEffect(() => {
    const nodes = pageRef.current?.querySelectorAll<HTMLElement>('[data-field-key]')
    nodes?.forEach((el) => {
      el.toggleAttribute('data-field-editing', freshFieldKey !== null && el.dataset.fieldKey === freshFieldKey)
    })
    return () => nodes?.forEach((el) => el.removeAttribute('data-field-editing'))
  }, [freshFieldKey, children])

  const [boxMode, setBoxMode] = useState(false)
  const [rulers, setRulers] = useState(false)
  type Guide = { id: number; axis: 'x' | 'y'; mm: number }
  const [guides, setGuides] = useState<Guide[]>([])
  const [cursorMm, setCursorMm] = useState<{ x: number; y: number } | null>(null)
  const [draggingGuideId, setDraggingGuideId] = useState<number | null>(null)
  const guideIdRef = useRef(1)

  function clientToPageMm(clientX: number, clientY: number) {
    const rect = pageRef.current?.getBoundingClientRect()
    if (!rect || rect.width === 0 || rect.height === 0) return null
    return {
      x: ((clientX - rect.left) / rect.width) * A4_MM.width,
      y: ((clientY - rect.top) / rect.height) * A4_MM.height,
    }
  }

  function startGuideCreate(axis: 'x' | 'y', clientX: number, clientY: number) {
    const pt = clientToPageMm(clientX, clientY)
    const id = guideIdRef.current++
    const initial = axis === 'x' ? Math.max(0, Math.min(A4_MM.width, pt?.x ?? 0)) : Math.max(0, Math.min(A4_MM.height, pt?.y ?? 0))
    setGuides((prev) => [...prev, { id, axis, mm: Number(initial.toFixed(1)) }])
    setDraggingGuideId(id)
  }

  useEffect(() => {
    if (draggingGuideId === null) return
    function onMove(e: PointerEvent) {
      const pt = clientToPageMm(e.clientX, e.clientY)
      if (!pt) return
      setCursorMm({
        x: Math.max(0, Math.min(A4_MM.width, pt.x)),
        y: Math.max(0, Math.min(A4_MM.height, pt.y)),
      })
      setGuides((prev) =>
        prev.map((g) => {
          if (g.id !== draggingGuideId) return g
          const raw = g.axis === 'x' ? pt.x : pt.y
          return { ...g, mm: Number(raw.toFixed(1)) }
        }),
      )
    }
    function onUp() {
      setGuides((prev) =>
        prev.filter((g) => {
          if (g.id !== draggingGuideId) return true
          const limit = g.axis === 'x' ? A4_MM.width : A4_MM.height
          return g.mm >= 1 && g.mm <= limit - 1
        }),
      )
      setDraggingGuideId(null)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [draggingGuideId])
  const [selection, setSelection] = useState<string[]>([])
  const [textTargets, setTextTargets] = useState<string[]>([])
  const wordBoxTarget =
    editorMode === 'text' && textTargets.length === 0 && activeWordKey?.startsWith('box:')
      ? (() => {
          const list = overrides.textBoxesByTemplate?.[templateId] ?? []
          const idx = list.findIndex((b) => b.id === activeWordKey.slice(4))
          return idx >= 0 ? [`textbox/${idx}`] : []
        })()
      : null
  const formatTargets = editorMode === 'text' ? (wordBoxTarget ?? textTargets) : selection
  type Point = { x: number; y: number }
  const [box, setBox] = useState<{ start: Point; end: Point; origin: Point } | null>(null)
  const marquee = useRef<{ start: Point; additive: boolean; id?: string } | null>(null)
  const selectionSelector = '[data-element], [data-line-index], [data-textbox], [data-nudge="logo-move"]'
  function itemId(el: HTMLElement) {
    if (el.dataset.element) return el.dataset.element
    if (el.dataset.lineIndex !== undefined) return `line/${el.dataset.lineIndex}`
    if (el.dataset.textbox !== undefined) return `textbox/${el.dataset.textbox}`
    return 'logo'
  }
  useEffect(() => {
    const nodes = pageRef.current?.querySelectorAll<HTMLElement>(selectionSelector)
    nodes?.forEach(el => el.toggleAttribute('data-selected', formatTargets.includes(itemId(el))))
    return () => nodes?.forEach(el => el.removeAttribute('data-selected'))
  }, [formatTargets, children])

  interface DragSession {
    lineIndex?: number
    elementKey?: string
    attachmentIndex?: number
    groupBase?: BrandOverrides
    mode:
      | 'group'
      | 'element'
      | 'seal'
      | 'heading'
      | 'resize'
      | 'line'
      | 'attachment'
      | 'attachment-resize'
      | 'textbox'
      | 'textbox-resize'
    recorded?: boolean
    startX: number
    startY: number
    baseWidthMm: number
    baseOffsetXMm: number
    baseOffsetYMm: number
    baseTopMm: number
    aspectRatio?: number
  }
  const drag = useRef<DragSession | null>(null)
  const draggedRef = useRef(false)

  const eff = {
    font:               (overrides.font               ?? brand.font)               as BrandConfig['font'],
    accentColor:         overrides.accentColor         ?? brand.accentColor         ?? '#000000',
    border:             (overrides.border              ?? brand.border)             as BrandConfig['border'],
    borderColor:         overrides.borderColor         ?? brand.borderColor         ?? overrides.accentColor ?? brand.accentColor ?? '#000000',
    borderWidthMm:       overrides.borderWidthMm       ?? brand.borderWidthMm       ?? 1.2,
    borderRadiusMm:      overrides.borderRadiusMm      ?? brand.borderRadiusMm      ?? (brand.coverLines || tabs.some(tab => tab.label === 'Footer') ? 0 : 4),
    logoWidthMm:         overrides.logoWidthMm         ?? brand.logoWidthMm ?? brand.coverImages?.find(image => image.src === '@logo')?.widthMm ?? 55,
    logoAlign:          (overrides.logoAlign           ?? brand.logoAlign           ?? 'center') as 'left'|'center'|'right',
    logoOffsetYMm:       overrides.logoOffsetYMm       ?? brand.logoOffsetYMm       ?? 0,
    logoOffsetXMm:       overrides.logoOffsetXMm       ?? brand.logoOffsetXMm       ?? 0,
    borderInsetMm:       overrides.borderInsetMm       ?? brand.borderInsetMm       ?? (brand.coverLines ? 8.47 : tabs.some(tab => tab.label === 'Footer') ? 10 : 14),
    institutionSizePt:   overrides.institutionSizePt   ?? brand.institutionSizePt   ?? 20,
    titleSizePt:         overrides.titleSizePt         ?? brand.titleSizePt         ?? 24,
    detailsSizePt:       overrides.detailsSizePt       ?? brand.detailsSizePt       ?? 20,
    contentTopMm:        overrides.contentTopMm        ?? brand.contentTopMm        ?? 28,
    institution:         overrides.institution          ?? brand.institution,
    address:             overrides.address              ?? brand.address             ?? '',
    detailsHeading:      overrides.detailsHeading      ?? brand.detailsHeading      ?? 'Submitted By :-',
    docType:             overrides.docType              ?? brand.docType             ?? '',
    docConnector:        overrides.docConnector         ?? brand.docConnector        ?? '',
  }

  const set = <K extends keyof BrandOverrides>(key: K, val: BrandOverrides[K]) =>
    patchOverrides({ [key]: val })

  function patchOverrides(partial: Partial<BrandOverrides>) {
    const next = { ...overrides, ...partial }
    if (drag.current) {
      if (JSON.stringify(next) === JSON.stringify(overrides)) return
      onChange(next, drag.current.recorded ?? false)
      drag.current.recorded = true
    } else {
      onChange(next)
    }
  }

  const lineOverrides = overrides.linesByTemplate?.[templateId] ?? {}
  const elements = overrides.elementsByTemplate?.[templateId] ?? {}
  function changeElement(key: string, changes: NonNullable<BrandConfig['textElements']>[string]) {
    set('elementsByTemplate', {
      ...overrides.elementsByTemplate,
      [templateId]: { ...elements, [key]: { ...brand.textElements?.[key], ...elements[key], ...changes } },
    })
  }

  /* ── Content tools: extra fields + inserted photos ── */

  const baseFields: FieldDef[] = meta?.fields ?? []
  const customFields: FieldDef[] = overrides.fieldsByTemplate?.[templateId] ?? []
  const hiddenFields = overrides.hiddenFieldsByTemplate?.[templateId] ?? []
  const fieldSlots = meta ? (EXTRA_FIELD_SLOTS[meta.layout] ?? []) : []
  const attachments = overrides.attachmentsByTemplate?.[templateId] ?? []
  const textBoxes: TextBox[] = overrides.textBoxesByTemplate?.[templateId] ?? []
  const allFields = [...baseFields, ...customFields]

  function writeCustomFields(next: FieldDef[]) {
    const fieldsByTemplate = { ...overrides.fieldsByTemplate }
    if (next.length > 0) fieldsByTemplate[templateId] = next
    else delete fieldsByTemplate[templateId]
    onChange({ ...overrides, fieldsByTemplate })
  }

  function addField() {
    const label = newFieldLabel.trim()
    if (!placement || !label || !meta || fieldSlots.length === 0) return
    const field: FieldDef = {
      key: customFieldKey(label, allFields.map((f) => f.key)),
      label,
      type: newFieldType,
      slot: fieldSlots[0].id,
      position: placement,
      ...(newFieldType === 'text' ? { maxLength: 60 } : {}),
    }
    const elementKey = `field:${field.key}`
    const nextElements = {
      ...elements,
      [elementKey]: { ...elements[elementKey], sizePt: 20 },
    }
    setFieldTarget(undefined)
    onChange({
      ...overrides,
      fieldsByTemplate: {
        ...overrides.fieldsByTemplate,
        [templateId]: [...customFields, field],
      },
      elementsByTemplate: {
        ...overrides.elementsByTemplate,
        [templateId]: nextElements,
      },
    })
    setFreshFieldKey(field.key)
    setTextTargets([elementKey])
    if (onSelectWord && editorMode === 'text') {
      onSelectWord(elementKey)
    }
    setPlacement(undefined)
    setTool(null)
    setNewFieldLabel('')
  }

  function removeField(key: string) {
    if (customFields.some((field) => field.key === key && field.position)) {
      writeCustomFields(customFields.filter((field) => field.key !== key))
      return
    }
    const next = { ...overrides.hiddenFieldsByTemplate }
    next[templateId] = [...hiddenFields, key]
    onChange({ ...overrides, hiddenFieldsByTemplate: next })
  }

  function deleteTarget({ key, line, offset }: FieldTarget) {
    const token = '{' + key + '}'
    const copies = brand.coverLines?.reduce((count, _, i) => count + getLine(i).text.split(token).length - 1, 0)
    if (line !== undefined && offset !== undefined && copies && copies > 1) {
      const text = getLine(line).text
      if (text.slice(offset, offset + token.length) !== token) return
      changeLine(line, { text: text.slice(0, offset) + ' ' + text.slice(offset + token.length) })
    } else removeField(key)
    setFieldTarget(undefined)
    setPlacement(undefined)
    setTextTargets([])
    setSelection([])
    setPopover(null)
    setTool(null)
  }

  function restoreField(key: string) {
    const remaining = hiddenFields.filter((hidden) => hidden !== key)
    const hiddenFieldsByTemplate = { ...overrides.hiddenFieldsByTemplate }
    if (remaining.length > 0) hiddenFieldsByTemplate[templateId] = remaining
    else delete hiddenFieldsByTemplate[templateId]
    onChange({ ...overrides, hiddenFieldsByTemplate })
  }

  function writeAttachments(next: PageAttachment[]) {
    const attachmentsByTemplate = { ...overrides.attachmentsByTemplate }
    if (next.length > 0) attachmentsByTemplate[templateId] = next
    else delete attachmentsByTemplate[templateId]
    if (Object.keys(attachmentsByTemplate).length === 0) {
      const rest = { ...overrides }
      delete rest.attachmentsByTemplate
      onChange(rest)
    } else {
      onChange({ ...overrides, attachmentsByTemplate })
    }
  }

  function updateAttachment(index: number, changes: Partial<PageAttachment>) {
    const current = overrides.attachmentsByTemplate?.[templateId] ?? []
    if (!current[index]) return
    patchOverrides({
      attachmentsByTemplate: {
        ...overrides.attachmentsByTemplate,
        [templateId]: current.map((item, i) => (i === index ? { ...item, ...changes } : item)),
      },
    })
  }

  function removeAttachment(index: number) {
    const current = overrides.attachmentsByTemplate?.[templateId] ?? []
    if (!current[index]) return
    writeAttachments(current.filter((_, i) => i !== index))
  }

  function writeTextBoxes(next: TextBox[]) {
    const textBoxesByTemplate = { ...overrides.textBoxesByTemplate }
    if (next.length > 0) textBoxesByTemplate[templateId] = next
    else delete textBoxesByTemplate[templateId]
    if (Object.keys(textBoxesByTemplate).length === 0) {
      const rest = { ...overrides }
      delete rest.textBoxesByTemplate
      onChange(rest)
    } else {
      onChange({ ...overrides, textBoxesByTemplate })
    }
  }

  function insertTextBox(xMm: number, yMm: number) {
    if (textBoxes.length >= MAX_TEXT_BOXES) {
      setContentError(`You can add up to ${MAX_TEXT_BOXES} text boxes to one template.`)
      setAddingTextBox(false)
      return
    }
    const box: TextBox = {
      id: nextContentId('tb'),
      text: onSelectWord ? '' : 'Text',
      xMm: Math.round(clamp(xMm - 25, 5, 160) * 10) / 10,
      yMm: Math.round(clamp(yMm - 5, 5, 260) * 10) / 10,
      widthMm: 50,
      heightMm: 12,
      sizePt: 20,
    }
    writeTextBoxes([...textBoxes, box])
    setTextTargets([`textbox/${textBoxes.length}`])
    setContentError(null)
    setAddingTextBox(false)
    setTool(null)
    if (onSelectWord) {
      setEditingTextBoxIndex(null)
      if (editorMode !== 'text') onModeChange('text')
      onSelectWord(`box:${box.id}`)
    } else {
      setEditingTextBoxIndex(textBoxes.length)
      onModeChange('position')
    }
  }

  function updateTextBox(index: number, changes: Partial<TextBox>) {
    const current = overrides.textBoxesByTemplate?.[templateId] ?? []
    if (!current[index]) return
    patchOverrides({
      textBoxesByTemplate: {
        ...overrides.textBoxesByTemplate,
        [templateId]: current.map((item, i) => (i === index ? { ...item, ...changes } : item)),
      },
    })
  }

  function removeTextBox(index: number) {
    const current = overrides.textBoxesByTemplate?.[templateId] ?? []
    if (!current[index]) return
    writeTextBoxes(current.filter((_, i) => i !== index))
    // Keep the edit panel pointed at the same box after the array shifts.
    setEditingTextBoxIndex((editing) =>
      editing === null || editing === index ? null : editing > index ? editing - 1 : editing,
    )
  }

  async function insertPhoto(file: File | undefined) {
    if (!file) return
    setContentError(null)
    try {
      const image = await fileToImageDataUri(file, 900)
      const ratio = image.height / image.width
      let widthMm = 80
      let heightMm = widthMm * ratio
      if (heightMm > 120) {
        heightMm = 120
        widthMm = heightMm / ratio
      }
      const attachment: PageAttachment = {
        id: nextContentId('photo'),
        src: image.src,
        xMm: Math.round(
          clamp((210 - widthMm) / 2 + attachments.length * 6, 0, 210 - widthMm) * 10,
        ) / 10,
        yMm: Math.round(
          clamp(297 - heightMm - 20 - attachments.length * 6, 5, 297 - heightMm) * 10,
        ) / 10,
        widthMm: Math.round(widthMm * 10) / 10,
        heightMm: Math.round(heightMm * 10) / 10,
      }
      writeAttachments([...attachments, attachment])
      setTool(null)
      onModeChange('position')
    } catch (e) {
      setContentError(e instanceof Error ? e.message : 'Could not read that image')
    } finally {
      if (photoInputRef.current) photoInputRef.current.value = ''
    }
  }

  /** Styling resets leave user content (fields, hidden fields, photos, text boxes) intact. */
  function resetStyling() {
    const content: BrandOverrides = {}
    if (overrides.wordByTemplate) content.wordByTemplate = overrides.wordByTemplate
    if (overrides.fieldsByTemplate) content.fieldsByTemplate = overrides.fieldsByTemplate
    if (overrides.hiddenFieldsByTemplate) content.hiddenFieldsByTemplate = overrides.hiddenFieldsByTemplate
    if (overrides.attachmentsByTemplate) content.attachmentsByTemplate = overrides.attachmentsByTemplate
    if (overrides.textBoxesByTemplate) content.textBoxesByTemplate = overrides.textBoxesByTemplate
    onChange(content)
  }

  function formatSelection(patch: TextFormat) {
    const lines = { ...lineOverrides }
    const items = { ...elements }
    const boxes = [...textBoxes]
    let boxesChanged = false
    for (const id of formatTargets) {
      if (id === 'logo') continue
      if (id.startsWith('line/')) {
        const index = Number(id.slice(5))
        lines[index] = { ...lines[index], ...patch }
      } else if (id.startsWith('textbox/')) {
        const index = Number(id.slice(8))
        if (boxes[index]) {
          boxes[index] = { ...boxes[index], ...patch }
          boxesChanged = true
        }
      } else {
        items[id] = { ...brand.textElements?.[id], ...items[id], ...patch }
      }
    }
    patchOverrides({
      linesByTemplate: { ...overrides.linesByTemplate, [templateId]: lines },
      elementsByTemplate: { ...overrides.elementsByTemplate, [templateId]: items },
      ...(boxesChanged
        ? {
            textBoxesByTemplate: {
              ...overrides.textBoxesByTemplate,
              [templateId]: boxes,
            },
          }
        : {}),
    })
  }

  function getLine(index: number) {
    return { ...brand.coverLines![index], ...lineOverrides[index] }
  }

  function changeLine(index: number, changes: LineAdjustments) {
    set('linesByTemplate', {
      ...overrides.linesByTemplate,
      [templateId]: { ...lineOverrides, [index]: { ...lineOverrides[index], ...changes } },
    })
  }

  function adjustSelection(base: BrandOverrides, dx: number, dy: number) {
    const next = { ...base }
    const lines = { ...base.linesByTemplate?.[templateId] }
    const items = { ...base.elementsByTemplate?.[templateId] }
    for (const id of selection) {
      if (id === 'logo') {
        next.logoOffsetXMm = clamp((base.logoOffsetXMm ?? brand.logoOffsetXMm ?? 0) + dx, -80, 80)
        next.logoOffsetYMm = clamp((base.logoOffsetYMm ?? brand.logoOffsetYMm ?? 0) + dy, -40, 40)
      } else if (id.startsWith('line/')) {
        const index = Number(id.slice(5))
        const line = { ...brand.coverLines![index], ...lines[index] }
        lines[index] = {
          ...lines[index],
          xMm: clamp((line.xMm ?? 25.4) + dx, 0, 210),
          yMm: clamp(line.yMm + dy, 0, 297),
        }
        next.linesByTemplate = { ...base.linesByTemplate, [templateId]: lines }
      } else if (id.startsWith('textbox/')) {
        const index = Number(id.slice(8))
        const boxes = [...(next.textBoxesByTemplate?.[templateId] ?? base.textBoxesByTemplate?.[templateId] ?? [])]
        if (boxes[index]) {
          boxes[index] = {
            ...boxes[index],
            xMm: clamp(boxes[index].xMm + dx, -50, 260),
            yMm: clamp(boxes[index].yMm + dy, -50, 297),
          }
          next.textBoxesByTemplate = { ...base.textBoxesByTemplate, [templateId]: boxes }
        }
      } else {
        const item = { ...brand.textElements?.[id], ...items[id] }
        items[id] = {
          ...item,
          xMm: clamp((item.xMm ?? 0) + dx, -210, 210),
          yMm: clamp((item.yMm ?? 0) + dy, -297, 297),
        }
        next.elementsByTemplate = { ...base.elementsByTemplate, [templateId]: items }
      }
    }
    patchOverrides(next)
  }

  function clamp(v: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, v))
  }

  function round05(v: number): number {
    return Math.round(v * 2) / 2
  }

  function pxPerMm(): number {
    return (A4_WIDTH_PX / 210) * scale
  }

  // Outline the active zone
  useEffect(() => {
    const root = pageRef.current
    if (!root) return
    const applied: HTMLElement[] = []
    if (popover) {
      root
        .querySelectorAll<HTMLElement>(popover.elementKey ? `[data-element="${CSS.escape(popover.elementKey)}"]` : popover.lineIndex === undefined ? `[data-zone="${popover.zone}"]` : `[data-line-index="${popover.lineIndex}"]`)
        .forEach((el) => {
          el.style.outline = '2px solid rgba(59,130,246,0.5)'
          el.style.outlineOffset = '2px'
          applied.push(el)
        })
    }
    return () => {
      for (const el of applied) {
        el.style.outline = ''
        el.style.outlineOffset = ''
      }
    }
  }, [popover])

  // Click outside closes popover (but not clicks on the preview or popover itself)
  const dismissPopover = useCallback((e: MouseEvent) => {
    if (!popoverRef.current) return
    if (popoverRef.current.contains(e.target as Node)) return
    if (pageRef.current?.contains(e.target as Node)) return
    setPopover(null)
  }, [])

  useEffect(() => {
    if (popover) {
      document.addEventListener('mousedown', dismissPopover)
      return () => document.removeEventListener('mousedown', dismissPopover)
    }
  }, [popover, dismissPopover])

  useEffect(() => {
    if (!popover) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setPopover(null) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [popover])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, [contenteditable]')) return
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
        e.preventDefault()
        onUndo?.()
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
        e.preventDefault()
        onRedo?.()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onUndo, onRedo])

  function hitElement(e: React.MouseEvent): HTMLElement {
    const els = document.elementsFromPoint?.(e.clientX, e.clientY) ?? []
    for (const el of els) {
      if (el instanceof HTMLElement && pageRef.current?.contains(el) && el !== pageRef.current) {
        return el
      }
    }
    return e.target as HTMLElement
  }

  function textElement(hit: HTMLElement) {
    return hit.closest<HTMLElement>('[data-element]') ??
      hit.closest('p, td, .sp-submitted-left, .sp-submitted-right')?.querySelector<HTMLElement>('[data-element]')
  }

  function handlePreviewClick(e: React.MouseEvent) {
    if (draggedRef.current) {
      draggedRef.current = false
      return
    }
    if ((e.target as HTMLElement).closest('.word-region-input') && !tool && !addingTextBox) return
    const hit = hitElement(e)
    const paper = hit.closest<HTMLElement>('[data-interactive]')
    const field = hit.closest<HTMLElement>('[data-field-key]')?.dataset.fieldKey
    const label = hit.closest<HTMLElement>('[data-element]')?.dataset.element
    const key = field ?? (label?.startsWith('label:') ? label.slice(6) : undefined)
    const line = hit.closest<HTMLElement>('[data-line-index]')?.dataset.lineIndex
    const offset = hit.closest<HTMLElement>('[data-token-offset]')?.dataset.tokenOffset
    const target = paper && key && allFields.some(f => f.key === key)
      ? { key, line: line === undefined ? undefined : Number(line), offset: offset === undefined ? undefined : Number(offset) }
      : undefined
    setFieldTarget(target)
    const rect = paper?.getBoundingClientRect()
    setPlacement(rect?.width && rect.height ? {
      xMm: clamp((e.clientX - rect.left) * 210 / rect.width, 0, 210),
      yMm: clamp((e.clientY - rect.top) * 297 / rect.height, 0, 297),
    } : undefined)
    if (addingTextBox) {
      const rect = paper?.getBoundingClientRect()
      if (rect?.width && rect.height) {
        const xMm = (e.clientX - rect.left) * 210 / rect.width
        const yMm = (e.clientY - rect.top) * 297 / rect.height
        insertTextBox(xMm, yMm)
      }
      setPopover(null)
      return
    }
    if (tool) {
      if (tool === 'remove-field' && target) deleteTarget(target)
      setPopover(null)
      return
    }
    if (hit.closest('[data-editing]')) return
    if (editingTextBoxIndex !== null && !hit.closest('[data-textbox]')) {
      setEditingTextBoxIndex(null)
    }
    if (freshFieldKey !== null && hit.closest('[data-field-key]')?.getAttribute('data-field-key') !== freshFieldKey) {
      setFreshFieldKey(null)
    }

    const deleteTextBox = hit.closest<HTMLElement>('[data-textbox-delete]')
    if (deleteTextBox) {
      e.stopPropagation()
      removeTextBox(Number(deleteTextBox.dataset.textboxDelete))
      setPopover(null)
      return
    }

    const deleteAttachment = hit.closest<HTMLElement>('[data-attachment-delete]')
    if (deleteAttachment) {
      e.stopPropagation()
      removeAttachment(Number(deleteAttachment.dataset.attachmentDelete))
      setPopover(null)
      return
    }

    if (editorMode === 'position') {
      const tb = hit.closest<HTMLElement>('[data-textbox]')
      if (tb) {
        const idx = Number(tb.dataset.textbox)
        if (Number.isInteger(idx) && textBoxes[idx]) {
          setEditingTextBoxIndex(idx)
          setPopover(null)
          return
        }
      }
    }

    const fieldKey = hit.closest('[data-field-key]')?.getAttribute('data-field-key')
    const brandKey = hit.closest('[data-brand-key]')?.getAttribute('data-brand-key')

    if (editorMode === 'text') {
      const node = textElement(hit) ?? hit.closest<HTMLElement>('[data-line-index]') ?? hit.closest<HTMLElement>('[data-textbox]')
      setTextTargets(node ? [itemId(node)] : [])
      if (onSelectWord) {
        const region = hit.closest<HTMLElement>('[data-word-key]') ?? node?.querySelector<HTMLElement>('[data-word-key]')
        onSelectWord(region?.dataset.wordKey ?? null)
        setPopover(null)
        return
      }
    }
    // Direct text edit on click (keeps editing intuitive; no extra double-click).
    if (editorMode === 'text' && fieldKey && onRequestEdit) {
      onRequestEdit(fieldKey)
    } else if (editorMode === 'text' && brandKey && onRequestBrandEdit) {
      onRequestBrandEdit(brandKey)
    }

    const zoneEl = hit.closest('[data-zone]') as HTMLElement | null
    const zoneId = editorMode === 'page' ? 'page' : zoneEl?.getAttribute('data-zone')
    const index = editorMode === 'page' ? undefined : zoneEl?.dataset.lineIndex
    const lineIndex = index === undefined ? undefined : Number(index)
    const element = editorMode === 'position' ? textElement(hit) : undefined
    const elementKey = element?.dataset.element
    if (!zoneId || (editorMode === 'text' && (zoneId === 'seal' || Boolean(fieldKey || brandKey)))) {
      setPopover(null)
      return
    }

    // Clicking the same zone toggles the style popover off, unless we just started editing.
    if (popover?.zone === zoneId && popover.lineIndex === lineIndex && popover.elementKey === elementKey && !fieldKey && !brandKey) {
      setPopover(null)
      return
    }

    const containerRect = pageRef.current!.getBoundingClientRect()
    const zoneRect = editorMode === 'page'
      ? new DOMRect(e.clientX, e.clientY, 0, 0)
      : (element ?? zoneEl ?? pageRef.current)!.getBoundingClientRect()
    const popoverWidth = 320
    const gap = 10

    // Place below the selected zone so it never covers the text itself.
    // Horizontal: prefer right side of the zone, then middle; always clamp inside preview.
    const rightAligned = zoneRect.right - containerRect.left - popoverWidth
    const middleAligned = zoneRect.left - containerRect.left + zoneRect.width / 2 - popoverWidth / 2
    const pick = rightAligned >= 8 ? rightAligned : middleAligned
    const leftPx = Math.min(Math.max(8, pick), Math.max(8, containerRect.width - popoverWidth - 8))

    const placeBelowTop = zoneRect.bottom - containerRect.top + gap
    const spaceBelow = containerRect.bottom - zoneRect.bottom
    const placement: 'bottom' | 'top' =
      spaceBelow < 170 && zoneRect.top - containerRect.top > 170 ? 'top' : 'bottom'
    const topPx = placement === 'bottom' ? placeBelowTop : zoneRect.top - containerRect.top - gap

    const sizePt = element ? Math.round(parseFloat(getComputedStyle(element).fontSize) * 0.75 * 10) / 10 : undefined
    setPopover({ zone: zoneId, lineIndex, elementKey, sizePt, topPx, leftPx, placement })
  }

  function handleDoubleClick(e: React.MouseEvent) {
    if (tool || addingTextBox) return
    if (editorMode === 'text' || selection.length || boxMode) return
    const hit = hitElement(e)
    if (hit.closest('[data-editing]')) return
    if (editingTextBoxIndex !== null && !hit.closest('[data-textbox]')) {
      setEditingTextBoxIndex(null)
    }
    if (freshFieldKey !== null && hit.closest('[data-field-key]')?.getAttribute('data-field-key') !== freshFieldKey) {
      setFreshFieldKey(null)
    }
    if (hit.closest('[data-attachment], [data-attachment-delete]')) return
    const tbEl = hit.closest<HTMLElement>('[data-textbox]')
    if (tbEl) {
      const idx = Number(tbEl.dataset.textbox)
      setEditingTextBoxIndex(idx)
      setPopover(null)
      return
    }
    const element = textElement(hit) ?? hit
    const field = element.closest<HTMLElement>('[data-field-key]')?.dataset.fieldKey
    const brandKey = element.closest<HTMLElement>('[data-brand-key]')?.dataset.brandKey
    if (field || brandKey) {
      setPopover(null)
      if (field) onRequestEdit?.(field)
      else if (brandKey) onRequestBrandEdit?.(brandKey)
      return
    }
    const line = hit.closest<HTMLElement>('[data-line-index]')
    if (!line) return
    const rect = pageRef.current!.getBoundingClientRect()
    const below = e.clientY - rect.top < rect.height - 120
    setPopover({
      zone: line.dataset.zone!, lineIndex: Number(line.dataset.lineIndex), editLineText: true,
      leftPx: clamp(e.clientX - rect.left, 8, Math.max(8, rect.width - 328)),
      topPx: e.clientY - rect.top + (below ? 12 : -12), placement: below ? 'bottom' : 'top',
    })
  }

  function handlePointerDown(e: React.PointerEvent) {
    if (tool || addingTextBox) return
    draggedRef.current = false
    if (editorMode === 'page' || e.button !== 0) return
    const hit = hitElement(e)
    if (hit.closest('[data-editing]') || hit.closest('.word-region-input')) return
    if (editorMode === 'text') {
      const additive = e.shiftKey || e.ctrlKey || e.metaKey
      if (!boxMode && !additive) return
      const textHit = textElement(hit) ?? hit.closest<HTMLElement>('[data-line-index]') ?? hit.closest<HTMLElement>('[data-textbox]')
      const id = textHit ? itemId(textHit) : undefined
      const start = { x: e.clientX, y: e.clientY }
      marquee.current = { start, additive, id }
      const rect = pageRef.current!.getBoundingClientRect()
      setBox({ start, end: start, origin: { x: rect.left, y: rect.top } })
      setPopover(null)
      onSelectWord?.(null)
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId)
      return
    }
    if (hit.closest('[data-attachment-delete], [data-textbox-delete]')) return

    const textboxResize = hit.closest<HTMLElement>('[data-textbox-resize]')
    const textboxMove = hit.closest<HTMLElement>('[data-nudge="textbox-move"]')
    if (textboxResize || textboxMove) {
      const handle = textboxResize ?? textboxMove!
      const index = Number(handle.dataset.textboxIndex ?? -1)
      const item = textBoxes[index]
      if (!item) return
      handle.focus({ preventScroll: true })
      e.preventDefault()
      drag.current = {
        mode: textboxResize ? 'textbox-resize' : 'textbox',
        attachmentIndex: index,
        startX: e.clientX,
        startY: e.clientY,
        baseWidthMm: item.widthMm,
        baseOffsetXMm: item.xMm,
        baseOffsetYMm: item.yMm,
        baseTopMm: eff.contentTopMm,
        aspectRatio: undefined,
      }
      e.currentTarget.setPointerCapture(e.pointerId)
      return
    }

    const attachmentResize = hit.closest<HTMLElement>('[data-attachment-resize]')
    const attachmentMove = hit.closest<HTMLElement>('[data-nudge="attachment-move"]')
    if (attachmentResize || attachmentMove) {
      const handle = attachmentResize ?? attachmentMove!
      const index = Number(
        handle.dataset.attachmentIndex ??
          handle.getAttribute('data-attachment-resize') ??
          -1,
      )
      const item = attachments[index]
      if (!item) return
      handle.focus({ preventScroll: true })
      e.preventDefault()
      drag.current = {
        mode: attachmentResize ? 'attachment-resize' : 'attachment',
        attachmentIndex: index,
        startX: e.clientX,
        startY: e.clientY,
        baseWidthMm: item.widthMm,
        baseOffsetXMm: item.xMm,
        baseOffsetYMm: item.yMm,
        baseTopMm: eff.contentTopMm,
        aspectRatio: item.widthMm / item.heightMm,
      }
      e.currentTarget.setPointerCapture(e.pointerId)
      return
    }

    const target = hit.closest<HTMLElement>(selectionSelector) ?? textElement(hit)
    const id = target ? itemId(target) : undefined
    const additive = e.shiftKey || e.ctrlKey || e.metaKey
    const movingGroup = id && selection.includes(id) && !additive
    if ((boxMode || additive) && !movingGroup) {
      const start = { x: e.clientX, y: e.clientY }
      marquee.current = { start, additive, id }
      const rect = pageRef.current!.getBoundingClientRect()
      setBox({ start, end: start, origin: { x: rect.left, y: rect.top } })
      setPopover(null)
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId)
      return
    }
    if (!movingGroup && selection.length) setSelection([])
    const onHandle = !!hit.closest('[data-drag-handle="logo"]')
    const zone = hit.closest('[data-zone]')?.getAttribute('data-zone')
    const index = hit.closest<HTMLElement>('[data-line-index]')?.dataset.lineIndex
    const lineIndex = index === undefined ? undefined : Number(index)
    const line = lineIndex === undefined ? undefined : getLine(lineIndex)
    const elementKey = textElement(hit)?.dataset.element
    const adjustment = elementKey ? elements[elementKey] ?? brand.textElements?.[elementKey] : undefined
    const mode: DragSession['mode'] | null = movingGroup ? 'group' : onHandle
      ? 'resize'
      : elementKey ? 'element' : line ? 'line' : zone === 'seal'
        ? 'seal'
        : zone === 'heading'
          ? 'heading'
          : null
    if (!mode) return
    hit.closest<HTMLElement>('[data-nudge], [data-drag-handle]')?.focus({ preventScroll: true })
    e.preventDefault()
    drag.current = {
      mode,
      groupBase: movingGroup ? overrides : undefined,
      startX: e.clientX,
      startY: e.clientY,
      baseWidthMm: eff.logoWidthMm,
      lineIndex,
      elementKey,
      baseOffsetXMm: elementKey ? adjustment?.xMm ?? 0 : line ? line.xMm ?? 25.4 : eff.logoOffsetXMm,
      baseOffsetYMm: elementKey ? adjustment?.yMm ?? 0 : line?.yMm ?? eff.logoOffsetYMm,
      baseTopMm: eff.contentTopMm,
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  function handlePointerMove(e: React.PointerEvent) {
    if (marquee.current) {
      const end = { x: e.clientX, y: e.clientY }
      setBox(previous => previous && { ...previous, end })
      return
    }
    const d = drag.current
    if (!d) return
    const dxPx = e.clientX - d.startX
    const dyPx = e.clientY - d.startY
    if (!draggedRef.current && Math.abs(dxPx) + Math.abs(dyPx) > 4) {
      draggedRef.current = true
    }
    if (!draggedRef.current) return
    setPopover(null)
    const mmPerPx = pxPerMm()
    if (d.mode === 'textbox' && d.attachmentIndex !== undefined) {
      updateTextBox(d.attachmentIndex, {
        xMm: clamp(round05(d.baseOffsetXMm + dxPx / mmPerPx), -50, 260),
        yMm: clamp(round05(d.baseOffsetYMm + dyPx / mmPerPx), -50, 297),
      })
    } else if (d.mode === 'textbox-resize' && d.attachmentIndex !== undefined) {
      const width = clamp(round05(d.baseWidthMm + dxPx / mmPerPx), 10, 200)
      updateTextBox(d.attachmentIndex, { widthMm: width })
    } else if (d.mode === 'attachment' && d.attachmentIndex !== undefined) {
      updateAttachment(d.attachmentIndex, {
        xMm: clamp(round05(d.baseOffsetXMm + dxPx / mmPerPx), -50, 260),
        yMm: clamp(round05(d.baseOffsetYMm + dyPx / mmPerPx), -50, 297),
      })
    } else if (d.mode === 'attachment-resize' && d.attachmentIndex !== undefined) {
      const ratio = d.aspectRatio || 1
      const width = clamp(
        round05(d.baseWidthMm + dxPx / mmPerPx),
        10,
        Math.min(200, 280 / ratio),
      )
      updateAttachment(d.attachmentIndex, {
        widthMm: width,
        heightMm: Math.round((width / ratio) * 10) / 10,
      })
    } else if (d.mode === 'group' && d.groupBase) {
      adjustSelection(d.groupBase, round05(dxPx / mmPerPx), round05(dyPx / mmPerPx))
    } else if (d.mode === 'element' && d.elementKey) {
      changeElement(d.elementKey, {
        xMm: clamp(round05(d.baseOffsetXMm + dxPx / mmPerPx), -210, 210),
        yMm: clamp(round05(d.baseOffsetYMm + dyPx / mmPerPx), -297, 297),
      })
    } else if (d.mode === 'line' && d.lineIndex !== undefined) {
      changeLine(d.lineIndex, {
        xMm: clamp(round05(d.baseOffsetXMm + dxPx / mmPerPx), 0, 210),
        yMm: clamp(round05(d.baseOffsetYMm + dyPx / mmPerPx), 0, 297),
      })
    } else if (d.mode === 'seal') {
      patchOverrides({
        logoOffsetXMm: clamp(round05(d.baseOffsetXMm + dxPx / mmPerPx), -80, 80),
        logoOffsetYMm: clamp(round05(d.baseOffsetYMm + dyPx / mmPerPx), -40, 40),
      })
    } else if (d.mode === 'resize') {
      patchOverrides({
        logoWidthMm: clamp(round05(d.baseWidthMm + dxPx / mmPerPx), 20, 120),
      })
    } else {
      patchOverrides({
        contentTopMm: clamp(round05(d.baseTopMm + dyPx / mmPerPx), 5, 80),
      })
    }
  }

  function handlePointerUp(e: React.PointerEvent) {
    const session = marquee.current
    if (session) {
      const { start, id, additive } = session
      const left = Math.min(start.x, e.clientX), right = Math.max(start.x, e.clientX)
      const top = Math.min(start.y, e.clientY), bottom = Math.max(start.y, e.clientY)
      const selector = editorMode === 'text' ? '[data-element], [data-line-index], [data-textbox]' : selectionSelector
      const setter = editorMode === 'text' ? setTextTargets : setSelection
      if (right - left + bottom - top > 4) {
        const hits = Array.from(pageRef.current!.querySelectorAll<HTMLElement>(selector))
          .filter(el => {
            const r = el.getBoundingClientRect()
            return r.width && r.height && r.right >= left && r.left <= right && r.bottom >= top && r.top <= bottom
          }).map(itemId)
        setter(previous => Array.from(new Set([...(additive ? previous : []), ...hits])))
      } else if (id) {
        setter(previous => previous.includes(id) ? previous.filter(key => key !== id) : [...previous, id])
      } else if (!additive) setter([])
      marquee.current = null
      setBox(null)
      draggedRef.current = true
    }
    if (drag.current?.mode === 'group') draggedRef.current = true
    drag.current = null
  }

  /**
   * Keyboard equivalent of the drag/resize gestures. The handles live in the
   * layout components (they must stay outside the editor's render tree so the
   * PDF path can render them without hooks), so this delegates from the page:
   * each focusable element carries `data-drag-handle` or `data-nudge`.
   */
  function handleKeyDown(e: React.KeyboardEvent) {
    if (editorMode !== 'position') return
    const target = e.target as HTMLElement
    const step = e.shiftKey ? KEY_NUDGE_SHIFT_MM : KEY_NUDGE_MM
    const isVertical = e.key === 'ArrowUp' || e.key === 'ArrowDown'
    const isHorizontal = e.key === 'ArrowLeft' || e.key === 'ArrowRight'
    if (!isVertical && !isHorizontal) return

    // Photo resize handle: right/up grows, left/down shrinks.
    const attachmentResize = target.closest<HTMLElement>('[data-attachment-resize]')
    if (attachmentResize === target) {
      const index = Number(attachmentResize.dataset.attachmentIndex ?? -1)
      const item = attachments[index]
      if (!item) return
      e.preventDefault()
      const grow = e.key === 'ArrowRight' || e.key === 'ArrowUp'
      const ratio = item.widthMm / item.heightMm || 1
      const width = clamp(
        round05(item.widthMm + (grow ? step : -step)),
        10,
        Math.min(200, 280 / ratio),
      )
      updateAttachment(index, {
        widthMm: width,
        heightMm: Math.round((width / ratio) * 10) / 10,
      })
      return
    }

    const textboxResize = target.closest<HTMLElement>('[data-textbox-resize]')
    if (textboxResize === target) {
      const index = Number(textboxResize.dataset.textboxIndex ?? -1)
      const item = textBoxes[index]
      if (!item) return
      e.preventDefault()
      const grow = e.key === 'ArrowRight' || e.key === 'ArrowUp'
      updateTextBox(index, {
        widthMm: clamp(round05(item.widthMm + (grow ? step : -step)), 10, 200),
      })
      return
    }

    // Resize handle: right/up grows, left/down shrinks.
    if (target.closest('[data-drag-handle="logo"]') === target) {
      e.preventDefault()
      const grow = e.key === 'ArrowRight' || e.key === 'ArrowUp'
      patchOverrides({
        logoWidthMm: clamp(
          round05(eff.logoWidthMm + (grow ? step : -step)),
          20,
          120,
        ),
      })
      return
    }

    // Move handles adjust a position rather than a size. Only act when the
    // handle itself is focused: arrow keys inside a nested editor must keep
    // moving the caret.
    const nudgeEl = target.closest<HTMLElement>('[data-nudge]')
    if (!nudgeEl || nudgeEl !== target) return
    const mode = nudgeEl.getAttribute('data-nudge')
    if (mode === 'content-top' && !isVertical) return

    e.preventDefault()
    const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0
    const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0

    if (mode === 'logo-move') {
      patchOverrides({
        logoOffsetXMm: clamp(round05(eff.logoOffsetXMm + dx), -80, 80),
        logoOffsetYMm: clamp(round05(eff.logoOffsetYMm + dy), -40, 40),
      })
    } else if (mode === 'attachment-move') {
      const index = Number(nudgeEl.dataset.attachmentIndex ?? -1)
      const item = attachments[index]
      if (!item) return
      updateAttachment(index, {
        xMm: clamp(round05(item.xMm + dx), -50, 260),
        yMm: clamp(round05(item.yMm + dy), -50, 297),
      })
    } else if (mode === 'textbox-move') {
      const index = Number(nudgeEl.dataset.textboxIndex ?? -1)
      const item = textBoxes[index]
      if (!item) return
      updateTextBox(index, {
        xMm: clamp(round05(item.xMm + dx), -50, 260),
        yMm: clamp(round05(item.yMm + dy), -50, 297),
      })
    } else if (mode === 'content-top') {
      patchOverrides({
        contentTopMm: clamp(round05(eff.contentTopMm + dy), 5, 80),
      })
    }
  }

  const tabLabel = (zoneId: string) =>
    tabs.find((t) => t.id === zoneId)?.label ?? (zoneId === 'page' ? 'Page' : zoneId)

  const ZONE_KEYS: Record<string, (keyof BrandOverrides)[]> = {
    heading: ['institution', 'address', 'institutionSizePt', 'font', 'accentColor', 'contentTopMm'],
    seal: ['logoWidthMm', 'logoAlign', 'logoOffsetYMm', 'logoOffsetXMm'],
    title: ['docType', 'docConnector', 'titleSizePt', 'font', 'accentColor'],
    details: ['detailsHeading', 'detailsSizePt', 'font'],
    page: ['border', 'borderColor', 'borderWidthMm', 'borderRadiusMm', 'borderInsetMm', 'accentColor', 'font'],
  }

  function resetZone(zone: ZoneId) {
    if (popover?.elementKey) {
      const key = popover.elementKey
      const next = { ...elements }
      const text = next[key]?.text
      if (text === undefined) delete next[key]
      else next[key] = { text }
      set('elementsByTemplate', { ...overrides.elementsByTemplate, [templateId]: next })
      return
    }
    if (popover?.lineIndex !== undefined && (editorMode !== 'page' || popover.editLineText)) {
      const index = popover.lineIndex
      const changes = { ...lineOverrides[index] }
      if (editorMode === 'text' || popover.editLineText) delete changes.text
      else {
        delete changes.xMm
        delete changes.yMm
        delete changes.widthMm
        delete changes.sizePt
      }
      set('linesByTemplate', { ...overrides.linesByTemplate, [templateId]: { ...lineOverrides, [index]: changes } })
      return
    }
    const keys = ZONE_KEYS[zone]?.filter(key => {
      if (zone === 'page' || zone === 'seal') return true
      const geometry = key === 'contentTopMm' || key.endsWith('SizePt')
      return editorMode === 'position' ? geometry : !geometry
    })
    if (!keys) return
    const next = { ...overrides }
    for (const k of keys) delete next[k]
    onChange(next)
  }

  function renderPopoverContent(zone: ZoneId) {
    if (popover?.elementKey) {
      const key = popover.elementKey
      const adjustment = elements[key] ?? brand.textElements?.[key]
      return <Row>
        <Field label="X offset"><NumInput value={adjustment?.xMm ?? 0} min={-210} max={210} unit="mm" onChange={xMm => changeElement(key, { xMm })} /></Field>
        <Field label="Y offset"><NumInput value={adjustment?.yMm ?? 0} min={-297} max={297} unit="mm" onChange={yMm => changeElement(key, { yMm })} /></Field>
        <Field label="Size"><NumInput value={adjustment?.sizePt ?? (popover.sizePt || 16)} min={4} max={72} unit="pt" onChange={sizePt => changeElement(key, { sizePt })} /></Field>
      </Row>
    }
    if (popover?.lineIndex !== undefined && (editorMode !== 'page' || popover.editLineText)) {
      const index = popover.lineIndex
      const line = getLine(index)
      if (editorMode === 'text' || popover.editLineText) {
        return <Field label="Line text"><LineText value={line.text}
          onChange={text => changeLine(index, { text })} /></Field>
      }
      return <Row>
        <Field label="X"><NumInput value={line.xMm ?? 25.4} min={0} max={210} unit="mm" onChange={xMm => changeLine(index, { xMm })} /></Field>
        <Field label="Y"><NumInput value={line.yMm} min={0} max={297} unit="mm" onChange={yMm => changeLine(index, { yMm })} /></Field>
        <Field label="Width"><NumInput value={line.widthMm ?? 159.2} min={1} max={210} unit="mm" onChange={widthMm => changeLine(index, { widthMm })} /></Field>
        <Field label="Size"><NumInput value={line.sizePt} min={4} max={72} unit="pt" onChange={sizePt => changeLine(index, { sizePt })} /></Field>
      </Row>
    }
    if (editorMode === 'position' && zone !== 'seal') {
      const key = zone === 'heading' ? 'institutionSizePt' : zone === 'title' ? 'titleSizePt' : 'detailsSizePt'
      return <Row>
        {zone === 'heading' && <Field label="Top"><NumInput value={eff.contentTopMm} min={5} max={80} unit="mm" onChange={v => set('contentTopMm', v)} /></Field>}
        <Field label="Size"><NumInput value={eff[key]} min={8} max={zone === 'heading' ? 40 : zone === 'title' ? 48 : 36} unit="pt" onChange={v => set(key, v)} /></Field>
      </Row>
    }
    if (zone === 'heading') return (
      <div className="space-y-1">
        {eff.institution.map((line, i) => (
          <TextInput key={i} value={line} placeholder={`Line ${i + 1}`}
            onChange={(v) => {
              const next = [...eff.institution]
              next[i] = v
              set('institution', next)
            }} />
        ))}
        <div className="flex gap-2">
          <button type="button" className="text-[10px] text-pencil hover:text-ink"
            onClick={() => set('institution', [...eff.institution, ''])}>
            + Add
          </button>
          {eff.institution.length > 1 && (
            <button type="button" className="text-[10px] text-pencil hover:text-ink"
              onClick={() => set('institution', eff.institution.slice(0, -1))}>
              - Remove
            </button>
          )}
        </div>
        <TextInput value={eff.address} placeholder="Address"
          onChange={(v) => set('address', v)} />
        <div className="border-t border-rule/50 pt-1" />
        <Row>
          <Field label="Font">
            <SelInput value={eff.font} options={FONT_OPTIONS} labels={FONT_LABELS}
              onChange={(v) => set('font', v)} />
          </Field>
          <Field label="Color">
            <ColorInput value={eff.accentColor} onChange={(v) => set('accentColor', v)} />
          </Field>
        </Row>
      </div>
    )

    if (zone === 'seal') return (
      <div className="space-y-1">
        <Row>
          <Field label="Width">
            <NumInput value={eff.logoWidthMm} min={20} max={120} unit="mm"
              onChange={(v) => set('logoWidthMm', v)} />
          </Field>
          {!brand.coverLines && <Field label="Align">
            <SelInput value={eff.logoAlign} options={['left','center','right']}
              labels={{ left: 'Left', center: 'Center', right: 'Right' }} width="w-20"
              onChange={(v) => set('logoAlign', v as BrandConfig['logoAlign'])} />
          </Field>}
          <Field label="Y">
            <NumInput value={eff.logoOffsetYMm} min={-40} max={40} unit="mm"
              onChange={(v) => set('logoOffsetYMm', v)} />
          </Field>
          <Field label="X">
            <NumInput value={eff.logoOffsetXMm} min={-80} max={80} unit="mm"
              onChange={(v) => set('logoOffsetXMm', v)} />
          </Field>
        </Row>
      </div>
    )

    if (zone === 'title') return (
      <div className="space-y-1">
        <Row>
          <Field label="Doc type">
            <TextInput value={eff.docType} placeholder="e.g. A Term Paper"
              onChange={(v) => set('docType', v)} />
          </Field>
          <Field label="Connector">
            <TextInput value={eff.docConnector} placeholder="on"
              onChange={(v) => set('docConnector', v)} />
          </Field>
        </Row>
        <Row>
          <Field label="Font">
            <SelInput value={eff.font} options={FONT_OPTIONS} labels={FONT_LABELS}
              onChange={(v) => set('font', v)} />
          </Field>
          <Field label="Color">
            <ColorInput value={eff.accentColor} onChange={(v) => set('accentColor', v)} />
          </Field>
        </Row>
      </div>
    )

    if (zone === 'details') return (
      <div className="space-y-1">
        <TextInput value={eff.detailsHeading} placeholder="e.g. Submitted By :-"
          onChange={(v) => set('detailsHeading', v)} />
        <Row>
          <Field label="Font">
            <SelInput value={eff.font} options={FONT_OPTIONS} labels={FONT_LABELS}
              onChange={(v) => set('font', v)} />
          </Field>
        </Row>
      </div>
    )

    if (zone === 'page') return (
      <div className="space-y-1.5">
        <Row>
          <Field label="Border">
            <SelInput value={eff.border} options={BORDER_OPTIONS} labels={BORDER_LABELS} width="w-32"
              onChange={(v) => set('border', v)} />
          </Field>
          <Field label="Width">
            <NumInput value={eff.borderWidthMm} min={0.2} max={5} step={0.2} unit="mm"
              onChange={(v) => set('borderWidthMm', v)} />
          </Field>
          <Field label="Corners">
            <NumInput value={eff.borderRadiusMm} min={0} max={20} unit="mm"
              onChange={(v) => set('borderRadiusMm', v)} />
          </Field>
          <Field label="Margin">
            <NumInput value={eff.borderInsetMm} min={2} max={40} unit="mm"
              onChange={(v) => set('borderInsetMm', v)} />
          </Field>
        </Row>
        <Row>
          <Field label="Border color">
            <ColorInput value={eff.borderColor} onChange={(v) => set('borderColor', v)} />
          </Field>
          <Field label="Accent">
            <ColorInput value={eff.accentColor} onChange={(v) => set('accentColor', v)} />
          </Field>
          <Field label="Font">
            <SelInput value={eff.font} options={FONT_OPTIONS} labels={FONT_LABELS}
              onChange={(v) => set('font', v)} />
          </Field>
        </Row>
      </div>
    )

    return null
  }

  function switchMode(mode: EditorMode) {
    setPlacement(undefined)
    setFieldTarget(undefined)
    setSelection([])
    setTextTargets([])
    setBoxMode(false)
    setAddingTextBox(false)
    setEditingTextBoxIndex(null)
    setFreshFieldKey(null)
    drag.current = null
    draggedRef.current = false
    setPopover(null)
    setTool(null)
    onModeChange(mode)
  }

  return (
    <div className="relative lg:contents">
      <div className="min-w-0 lg:col-start-1 lg:row-start-1">
      {/* ── Toolbar: history, content tools, preview modes ── */}
      <div className="editor-command-row mb-1.5 flex min-w-0 flex-wrap items-center gap-1">
        <div className="flex w-fit shrink-0 items-center overflow-hidden rounded border border-rule bg-sheet"
          role="group" aria-label="Edit history">
          <ToolButton label="Undo (Ctrl+Z)" onClick={onUndo} disabled={!canUndo}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 14 4 9l5-5" />
              <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
            </svg>
          </ToolButton>
          <ToolDivider />
          <ToolButton label="Redo (Ctrl+Y)" onClick={onRedo} disabled={!canRedo}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m15 14 5-5-5-5" />
              <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
            </svg>
          </ToolButton>
          <ToolDivider />
          <ToolButton label="Reset all styling to template defaults" onClick={resetStyling}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 12a9 9 0 1 0 3-6.7" />
              <path d="M3 4v5h5" />
            </svg>
          </ToolButton>
        </div>

        {meta && (editorMode === 'text' || editorMode === 'position') && (
          <div className="flex w-fit shrink-0 items-center overflow-hidden rounded border border-rule bg-sheet"
            role="group" aria-label="Fields and photos">
            {editorMode === 'position' && (
              <>
                <ToolButton label="Insert a photo" onClick={() => photoInputRef.current?.click()}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                    strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="3" y="4" width="18" height="16" rx="2" />
                    <circle cx="8.5" cy="9" r="1.5" />
                    <path d="m21 15-5-5L5 20" />
                  </svg>
                </ToolButton>
                <ToolDivider />
              </>
            )}
            <ToolButton
              label="Add a text box"
              pressed={addingTextBox}
              onClick={() => {
                setAddingTextBox(!addingTextBox)
                setTool(null)
                setPopover(null)
                setContentError(null)
                setEditingTextBoxIndex(null)
              }}
            >
              <span className="text-sm font-bold leading-none">T</span>
            </ToolButton>
            {fieldSlots.length > 0 && (
              <>
                <ToolDivider />
                <ToolButton
                  label="Add a field"
                  pressed={tool === 'add-field'}
                  onClick={() => {
                    setTool(tool === 'add-field' ? null : 'add-field')
                    setPopover(null)
                    setContentError(null)
                  }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                    strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="3" y="3" width="18" height="18" rx="3" />
                    <path d="M12 8v8M8 12h8" />
                  </svg>
                </ToolButton>
                <ToolDivider />
                <ToolButton
                  label="Delete a field"
                  pressed={tool === 'remove-field'}
                  disabled={!!placement && !fieldTarget}
                  onClick={() => fieldTarget ? deleteTarget(fieldTarget) : setTool(tool === 'remove-field' ? null : 'remove-field')}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                    strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M4 7h16M10 11v6M14 11v6" />
                    <path d="M6 7l1 13h10l1-13" />
                    <path d="M9 7V4h6v3" />
                  </svg>
                </ToolButton>
              </>
            )}
          </div>
        )}

      {(editorMode === 'text' || editorMode === 'position') && (() => {
        const activeTargets = editorMode === 'text' ? textTargets : selection
        const showCount = editorMode === 'position' ? activeTargets.length > 0 : boxMode || activeTargets.length > 1
        return (
          <div className="flex w-fit shrink-0 items-center overflow-hidden rounded border border-rule bg-sheet text-[11px]"
            role="group" aria-label="Selection tools">
            <ToolButton label="Box select" pressed={boxMode}
              onClick={() => { setBoxMode(!boxMode); setPopover(null); onSelectWord?.(null) }}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="4" y="4" width="16" height="16" rx="1" strokeDasharray="3 2" />
              </svg>
            </ToolButton>
            {showCount && (
              <>
                <ToolDivider />
                <span aria-live="polite" className="px-1.5 font-medium tabular-nums text-ink whitespace-nowrap">
                  {activeTargets.length} selected
                </span>
                <ToolButton
                  label="Clear selection"
                  onClick={() => {
                    if (editorMode === 'text') setTextTargets([])
                    else setSelection([])
                    setBoxMode(false)
                  }}
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                    strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m6 6 12 12M18 6 6 18" />
                  </svg>
                </ToolButton>
              </>
            )}
          </div>
        )
      })()}
        <div role="group" aria-label="Preview mode"
          className="ml-auto inline-flex shrink-0 items-center overflow-hidden rounded border border-rule bg-sheet">
          <ToolButton label="Edit text" pressed={editorMode === 'text'} onClick={() => switchMode('text')} showLabel>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m4 20 4-1 11-11-3-3L5 16l-1 4Z" />
              <path d="m14 6 3 3" />
            </svg>
          </ToolButton>
          <ToolDivider />
          <ToolButton label="Position" pressed={editorMode === 'position'} onClick={() => switchMode('position')} showLabel>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3v18M3 12h18" />
              <path d="m9 6 3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" />
            </svg>
          </ToolButton>
          <ToolDivider />
          <ToolButton label="Page" pressed={editorMode === 'page'} onClick={() => switchMode('page')} showLabel>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <path d="M7 8h10M7 12h10M7 16h6" />
            </svg>
          </ToolButton>
        </div>
      </div>

      {editorMode === 'text' && (
        <TextToolbar page={pageRef} selected={formatTargets} revision={children} onFormat={formatSelection}
          rulers={rulers} onRulersChange={setRulers} />
      )}
      {editorMode === 'position' && (
        <PositionToolbar
          page={pageRef}
          selected={formatTargets}
          revision={children}
          onFormat={formatSelection}
          hasLogo={Boolean(brand.logo || brand.coverImages?.some((img) => img.src === '@logo'))}
          hasCoverImages={Boolean(brand.coverImages)}
          hasCoverLines={Boolean(brand.coverLines)}
          eff={eff}
          onSet={set}
          rulers={rulers}
          onRulersChange={setRulers}
        />
      )}
      {editorMode === 'page' && (
        <PageToolbar eff={eff} onSet={set} />
      )}

      <input
        ref={photoInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        aria-label="Insert a photo file"
        onChange={(event) => insertPhoto(event.target.files?.[0])}
      />

      {tool === 'add-field' && !placement && <p className="mb-2 text-xs text-pencil">Click the exact spot on the page for the new field.</p>}
      {tool === 'add-field' && placement && meta && (
        <div className="mb-2 rounded border border-rule bg-sheet p-2.5 text-[11px]"
          role="region" aria-label="Add a field">
          <div className="flex flex-wrap items-end gap-2">
            <label className="min-w-0 flex-1">
              <span className="mb-1 block text-[10px] font-medium uppercase tracking-wide text-pencil">New field</span>
              <input
                className="field-input"
                autoFocus
                value={newFieldLabel}
                placeholder="e.g. Subject code"
                onChange={(event) => setNewFieldLabel(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    addField()
                  }
                }}
              />
            </label>
            <label>
              <span className="mb-1 block text-[10px] font-medium uppercase tracking-wide text-pencil">Type</span>
              <select
                className="field-input"
                value={newFieldType}
                onChange={(event) => setNewFieldType(event.target.value as ExtraFieldType)}
              >
                {(Object.keys(FIELD_TYPE_LABELS) as ExtraFieldType[]).map((type) => (
                  <option key={type} value={type}>{FIELD_TYPE_LABELS[type]}</option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="btn-ghost !px-2.5 !py-1 !text-xs"
              onClick={addField}
              disabled={!newFieldLabel.trim()}
            >
              Add field
            </button>
            <button type="button" aria-label="Close add field" title="Close"
              className="pb-1.5 text-sm text-pencil hover:text-ink"
              onClick={() => setTool(null)}>
              ×
            </button>
          </div>
        </div>
      )}

      {tool === 'remove-field' && meta && (
        <div className="mb-2 rounded border border-rule bg-sheet p-2.5 text-[11px]"
          role="region" aria-label="Delete a field">
          Click the field you want to delete. Undo restores it.
          {hiddenFields.map(key => <button key={key} type="button" className="ml-2 underline" onClick={() => restoreField(key)}>
            Restore {allFields.find(field => field.key === key)?.label ?? key}
          </button>)}
        </div>
      )}

      {contentError && (
        <p className="mb-2 text-xs text-margin" role="alert">{contentError}</p>
      )}

      {addingTextBox && <p className="mb-2 text-xs text-pencil">Click the page where you want the text box.</p>}

      {editingTextBoxIndex !== null && textBoxes[editingTextBoxIndex] && (
        <div className="mb-2 rounded border border-rule bg-sheet p-2.5 text-[11px]"
          role="region" aria-label="Edit text box">
          <div className="mb-1.5 flex items-center gap-2">
            <span className="text-[9px] font-semibold uppercase tracking-widest text-pencil">Text box</span>
            <button type="button" onClick={() => setEditingTextBoxIndex(null)}
              className="ml-auto text-pencil hover:text-ink text-xs leading-none" aria-label="Close">×</button>
          </div>
          <textarea
            className="mb-2 w-full rounded border border-rule bg-sheet px-1.5 py-1 text-xs text-ink"
            rows={3}
            aria-label="Text box content"
            maxLength={300}
            value={textBoxes[editingTextBoxIndex].text}
            onChange={(e) => updateTextBox(editingTextBoxIndex, { text: e.target.value })}
            onKeyDown={(e) => { if (e.key === 'Escape') setEditingTextBoxIndex(null) }}
            placeholder="Type your text here…"
            autoFocus
          />
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] font-medium uppercase tracking-wide text-pencil">Size</span>
              <input type="number" min={6} max={72} step={1}
                value={textBoxes[editingTextBoxIndex].sizePt ?? 20}
                onChange={(e) => updateTextBox(editingTextBoxIndex, { sizePt: Number(e.target.value) })}
                className="w-14 rounded border border-rule bg-sheet px-1.5 py-1 text-xs text-ink tabular-nums" />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] font-medium uppercase tracking-wide text-pencil">Color</span>
              <input type="color" value={textBoxes[editingTextBoxIndex].color ?? '#000000'}
                onChange={(e) => updateTextBox(editingTextBoxIndex, { color: e.target.value })}
                className="h-7 w-7 cursor-pointer rounded border border-rule bg-sheet p-0.5" />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] font-medium uppercase tracking-wide text-pencil">Align</span>
              <select value={textBoxes[editingTextBoxIndex].align ?? 'left'}
                onChange={(e) => updateTextBox(editingTextBoxIndex, { align: e.target.value as 'left' | 'center' | 'right' })}
                className="rounded border border-rule bg-sheet px-1.5 py-1 text-xs text-ink">
                <option value="left">Left</option>
                <option value="center">Center</option>
                <option value="right">Right</option>
              </select>
            </label>
            <div className="flex items-center gap-1 self-end">
              <button type="button"
                aria-label="Bold"
                aria-pressed={Boolean(textBoxes[editingTextBoxIndex].bold)}
                className={`h-7 w-7 rounded border text-xs font-bold ${textBoxes[editingTextBoxIndex].bold ? 'border-ink bg-ink text-sheet' : 'border-rule text-pencil hover:text-ink'}`}
                onClick={() => updateTextBox(editingTextBoxIndex, { bold: !textBoxes[editingTextBoxIndex].bold })}>
                B
              </button>
              <button type="button"
                aria-label="Italic"
                aria-pressed={Boolean(textBoxes[editingTextBoxIndex].italic)}
                className={`h-7 w-7 rounded border text-xs italic ${textBoxes[editingTextBoxIndex].italic ? 'border-ink bg-ink text-sheet' : 'border-rule text-pencil hover:text-ink'}`}
                onClick={() => updateTextBox(editingTextBoxIndex, { italic: !textBoxes[editingTextBoxIndex].italic })}>
                I
              </button>
            </div>
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] font-medium uppercase tracking-wide text-pencil">Border</span>
              <select value={textBoxes[editingTextBoxIndex].borderWidthPx ?? 0}
                onChange={(e) => updateTextBox(editingTextBoxIndex, { borderWidthPx: Number(e.target.value) })}
                className="rounded border border-rule bg-sheet px-1.5 py-1 text-xs text-ink">
                <option value={0}>None</option>
                <option value={1}>Thin</option>
                <option value={2}>Medium</option>
                <option value={3}>Thick</option>
              </select>
            </label>
            <button
              type="button"
              onClick={() => setEditingTextBoxIndex(null)}
              className="btn-ghost ml-auto self-end !px-2.5 !py-1 !text-xs"
            >
              Done
            </button>
          </div>
        </div>
      )}

      <p className="mb-2 text-xs text-pencil" aria-live="polite">
        {editorMode === 'text' ? 'Click text to edit or select words to format. Double-click blank space to add a text box.' : editorMode === 'page' ? 'Adjust page border, margins, colors, and font above - or click the page for quick settings. Double-click text to edit it.' :
          'Click an item to position or resize it. Shift-click to select multiple items, or use Box select and drag a rectangle. Drag selected items together. Double-click text to edit it.'}
      </p>
      </div>
      <div className="relative w-full lg:col-start-1 lg:row-start-2">
      <div
        className={`relative ${rulers && editorMode !== 'page' ? 'pl-5 pt-5' : ''}`}
        onPointerMove={(e) => {
          if (!rulers || editorMode === 'page') return
          const pt = clientToPageMm(e.clientX, e.clientY)
          if (!pt) return
          if (pt.x >= 0 && pt.x <= A4_MM.width && pt.y >= 0 && pt.y <= A4_MM.height) {
            setCursorMm({ x: pt.x, y: pt.y })
          } else {
            setCursorMm(null)
          }
        }}
        onPointerLeave={() => { if (draggingGuideId === null) setCursorMm(null) }}
      >
      <div
        ref={pageRef}
        data-editor-mode={editorMode}
        style={{ touchAction: boxMode ? 'none' : undefined }}
        className="relative w-full"
        onClickCapture={editorMode === 'text' && (tool || addingTextBox) ? event => {
          handlePreviewClick(event)
          event.stopPropagation()
        } : undefined}
        onClick={handlePreviewClick}
        onDoubleClick={handleDoubleClick}
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => { drag.current = null; marquee.current = null; setBox(null) }}
      >
        {children}
        {tool === 'add-field' && placement && (
          <div
            aria-hidden
            data-placement-preview
            className="pointer-events-none absolute z-20"
            style={{
              left: `${(placement.xMm / A4_MM.width) * 100}%`,
              top: `${(placement.yMm / A4_MM.height) * 100}%`,
              fontSize: `${Math.round(20 * scale * 10) / 10}pt`,
              lineHeight: 1.3,
              padding: '1px 4px',
              outline: '1.5px dashed #2563eb',
              outlineOffset: '2px',
              borderRadius: '2px',
              backgroundColor: 'rgba(37, 99, 235, 0.04)',
              color: '#1C2B6B',
              whiteSpace: 'nowrap',
            }}
          >
            [{newFieldLabel.trim() || 'New field'}]
          </div>
        )}
        {box && <div aria-hidden className="pointer-events-none absolute z-20 border border-blue-600 bg-blue-500/15"
          style={{
            left: Math.min(box.start.x, box.end.x) - box.origin.x,
            top: Math.min(box.start.y, box.end.y) - box.origin.y,
            width: Math.abs(box.start.x - box.end.x), height: Math.abs(box.start.y - box.end.y),
          }} />}
      </div>
      {rulers && editorMode !== 'page' && (
        <PageRulers
          cursorMm={cursorMm}
          guides={guides}
          draggingGuideId={draggingGuideId}
          onStartGuideCreate={startGuideCreate}
          onStartGuideDrag={setDraggingGuideId}
          onRemoveGuide={(id) => setGuides((prev) => prev.filter((g) => g.id !== id))}
          onClearGuides={() => setGuides([])}
        />
      )}
      </div>

      {popover && (
        <div
          key={`${popover.elementKey}-${popover.zone}-${popover.lineIndex}-${editorMode}`}
          ref={popoverRef}
          className="absolute z-30 w-80 max-w-[calc(100%_-_1rem)] rounded-md border border-rule bg-sheet/95 px-2.5 py-2 shadow-md backdrop-blur-sm text-[11px]"
          style={{
            top: popover.topPx + (rulers && editorMode !== 'page' ? 20 : 0),
            left: popover.leftPx + (rulers && editorMode !== 'page' ? 20 : 0),
            transform: popover.placement === 'top' ? 'translateY(-100%)' : undefined,
          }}
        >
          <div className="mb-1.5 flex items-center gap-2">
            <span className="text-[9px] font-semibold uppercase tracking-widest text-pencil">
              {tabLabel(popover.zone)}
            </span>
            <button type="button" onClick={() => resetZone(popover.zone)}
              className="text-[9px] text-pencil hover:text-ink">
              Reset
            </button>
            <button type="button" onClick={() => setPopover(null)}
              className="ml-auto text-pencil hover:text-ink text-xs leading-none"
              aria-label="Close">
              ×
            </button>
          </div>
          {renderPopoverContent(popover.zone)}
        </div>
      )}
      </div>
    </div>
  )
}

function PositionToolbar({
  page,
  selected,
  revision,
  onFormat,
  hasLogo,
  hasCoverImages,
  hasCoverLines,
  eff,
  onSet,
  rulers,
  onRulersChange,
}: {
  page: React.RefObject<HTMLDivElement | null>
  selected: string[]
  revision: unknown
  onFormat: (patch: TextFormat) => void
  hasLogo: boolean
  hasCoverImages: boolean
  hasCoverLines: boolean
  eff: {
    logoWidthMm: number
    logoAlign: 'left' | 'center' | 'right'
    logoOffsetXMm: number
    logoOffsetYMm: number
    contentTopMm: number
  }
  onSet: <K extends keyof BrandOverrides>(key: K, val: BrandOverrides[K]) => void
  rulers: boolean
  onRulersChange: (open: boolean) => void
}) {
  const formats = useSelectedFormats(page, selected, revision)
  const size = formats.every((f) => f.sizePt === formats[0]?.sizePt) ? formats[0]?.sizePt : undefined
  const numCls = 'h-6 w-10 rounded border border-rule/60 bg-paper/50 px-1 text-center text-[11px] text-ink tabular-nums !outline-none focus:border-ink/80 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none'
  const btnCls = 'inline-flex h-6 w-6 shrink-0 items-center justify-center rounded transition-colors hover:bg-rule/35 disabled:cursor-not-allowed disabled:opacity-35'

  return (
    <div
      role="group"
      aria-label="Position and size settings"
      className="mb-2 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 rounded-md border border-rule bg-sheet px-1.5 py-1 text-xs"
    >
      <div className="flex items-center gap-0.5">
        <span className="mr-0.5 text-[10px] font-medium uppercase tracking-wide text-pencil">Size</span>
        <button
          type="button"
          className={btnCls}
          title="Decrease font size"
          aria-label="Decrease selected text size"
          disabled={!formats.length || size === undefined || size <= 4}
          onClick={() => onFormat({ sizePt: Math.max(4, (size ?? 12) - 1) })}
        >
          −
        </button>
        <input
          key={JSON.stringify([selected, size])}
          type="number"
          aria-label="Selected text size"
          title="Selected text size in points"
          min={4}
          max={72}
          step="0.1"
          placeholder="pt"
          disabled={!formats.length}
          defaultValue={size ?? ''}
          className="h-6 w-8 shrink-0 rounded border border-rule/60 bg-paper/50 text-center text-[11px] tabular-nums !outline-none focus:border-ink/80 disabled:opacity-45 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
          onBlur={(e) => {
            const n = e.target.valueAsNumber
            if (n >= 4 && n <= 72 && n !== size) onFormat({ sizePt: n })
            else e.target.value = size?.toString() ?? ''
          }}
        />
        <button
          type="button"
          className={btnCls}
          title="Increase font size"
          aria-label="Increase selected text size"
          disabled={!formats.length || size === undefined || size >= 72}
          onClick={() => onFormat({ sizePt: Math.min(72, (size ?? 12) + 1) })}
        >
          +
        </button>
      </div>

      {hasLogo && (
        <>
          <span aria-hidden className="h-3.5 w-px bg-rule" />
          <div className="flex items-center gap-1">
            <span className="text-[10px] font-medium uppercase tracking-wide text-pencil">Logo</span>
            <input
              type="number"
              aria-label="Logo width mm"
              title="Logo width (mm)"
              min={20}
              max={120}
              step={1}
              value={eff.logoWidthMm}
              onChange={(e) => {
                const n = Number(e.target.value)
                if (Number.isFinite(n)) onSet('logoWidthMm', Math.max(20, Math.min(120, n)))
              }}
              className={numCls}
            />
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[10px] font-medium uppercase tracking-wide text-pencil">X</span>
            <input
              type="number"
              aria-label="Logo X offset mm"
              title="Logo horizontal offset (mm)"
              min={-80}
              max={80}
              step={1}
              value={eff.logoOffsetXMm}
              onChange={(e) => {
                const n = Number(e.target.value)
                if (Number.isFinite(n)) onSet('logoOffsetXMm', Math.max(-80, Math.min(80, n)))
              }}
              className="h-6 w-9 rounded border border-rule/60 bg-paper/50 px-1 text-center text-[11px] text-ink tabular-nums !outline-none focus:border-ink/80 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
            />
            <span className="text-[10px] font-medium uppercase tracking-wide text-pencil">Y</span>
            <input
              type="number"
              aria-label="Logo Y offset mm"
              title="Logo vertical offset (mm)"
              min={-50}
              max={50}
              step={1}
              value={eff.logoOffsetYMm}
              onChange={(e) => {
                const n = Number(e.target.value)
                if (Number.isFinite(n)) onSet('logoOffsetYMm', Math.max(-50, Math.min(50, n)))
              }}
              className="h-6 w-9 rounded border border-rule/60 bg-paper/50 px-1 text-center text-[11px] text-ink tabular-nums !outline-none focus:border-ink/80 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
            />
          </div>
          {!hasCoverImages && (
            <select
              aria-label="Logo alignment"
              title="Logo alignment"
              value={eff.logoAlign}
              onChange={(e) => onSet('logoAlign', e.target.value as 'left' | 'center' | 'right')}
              className="h-6 rounded border border-rule/60 bg-paper/50 px-1 text-[11px] text-ink !outline-none focus:border-ink/80"
            >
              <option value="left">Left</option>
              <option value="center">Center</option>
              <option value="right">Right</option>
            </select>
          )}
        </>
      )}

      {!hasCoverLines && (
        <>
          <span aria-hidden className="h-3.5 w-px bg-rule" />
          <div className="flex items-center gap-1">
            <span className="text-[10px] font-medium uppercase tracking-wide text-pencil">Top</span>
            <input
              type="number"
              aria-label="Content top margin mm"
              title="Top padding (mm)"
              min={5}
              max={80}
              step={1}
              value={eff.contentTopMm}
              onChange={(e) => {
                const n = Number(e.target.value)
                if (Number.isFinite(n)) onSet('contentTopMm', Math.max(5, Math.min(80, n)))
              }}
              className={numCls}
            />
          </div>
        </>
      )}

      <div className="ml-auto flex items-center gap-0.5">
        <span aria-hidden className="mx-0.5 h-3.5 w-px bg-rule" />
        <RulerToggleButton rulers={rulers} onRulersChange={onRulersChange} />
      </div>
    </div>
  )
}

function PageToolbar({
  eff,
  onSet,
}: {
  eff: {
    border: BrandConfig['border']
    borderWidthMm: number
    borderRadiusMm: number
    borderInsetMm: number
    borderColor: string
    accentColor: string
    font: BrandConfig['font']
  }
  onSet: <K extends keyof BrandOverrides>(key: K, val: BrandOverrides[K]) => void
}) {
  const numCls = 'h-6 w-11 rounded border border-rule/60 bg-paper/50 px-1 text-center text-[11px] text-ink tabular-nums !outline-none focus:border-ink/80 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none'

  return (
    <div
      role="group"
      aria-label="Page style settings"
      className="mb-2 divide-y divide-rule/50 rounded-md border border-rule bg-sheet text-xs"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1.5 px-2 py-1.5">
        <div className="flex min-w-[140px] flex-1 items-center gap-1.5">
          <span className="text-[10px] font-medium uppercase tracking-wide text-pencil">Border</span>
          <select
            aria-label="Page border"
            value={eff.border}
            onChange={(e) => onSet('border', e.target.value as BrandConfig['border'])}
            className="h-6 min-w-0 flex-1 rounded border border-rule/60 bg-paper/50 px-1.5 text-[11px] text-ink !outline-none focus:border-ink/80"
          >
            {BORDER_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>{BORDER_LABELS[opt]}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1">
          <span className="text-[10px] font-medium uppercase tracking-wide text-pencil">Width</span>
          <input
            type="number"
            aria-label="Page border width"
            min={0.2}
            max={5}
            step={0.2}
            value={eff.borderWidthMm}
            onChange={(e) => {
              const n = Number(e.target.value)
              if (Number.isFinite(n)) onSet('borderWidthMm', Math.max(0.2, Math.min(5, n)))
            }}
            className={numCls}
          />
          <span className="text-[10px] text-pencil">mm</span>
        </div>

        <div className="flex items-center gap-1">
          <span className="text-[10px] font-medium uppercase tracking-wide text-pencil">Corners</span>
          <input
            type="number"
            aria-label="Page border corners"
            min={0}
            max={20}
            step={1}
            value={eff.borderRadiusMm}
            onChange={(e) => {
              const n = Number(e.target.value)
              if (Number.isFinite(n)) onSet('borderRadiusMm', Math.max(0, Math.min(20, n)))
            }}
            className={numCls}
          />
          <span className="text-[10px] text-pencil">mm</span>
        </div>

        <div className="flex items-center gap-1">
          <span className="text-[10px] font-medium uppercase tracking-wide text-pencil">Margin</span>
          <input
            type="number"
            aria-label="Page margin"
            min={2}
            max={40}
            step={1}
            value={eff.borderInsetMm}
            onChange={(e) => {
              const n = Number(e.target.value)
              if (Number.isFinite(n)) onSet('borderInsetMm', Math.max(2, Math.min(40, n)))
            }}
            className={numCls}
          />
          <span className="text-[10px] text-pencil">mm</span>
        </div>
      </div>

      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 px-2 py-1.5">
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-medium uppercase tracking-wide text-pencil">Border color</span>
          <input
            type="color"
            aria-label="Page border color"
            value={eff.borderColor}
            onChange={(e) => onSet('borderColor', e.target.value)}
            className="h-6 w-7 cursor-pointer rounded border border-rule/60 bg-sheet p-0.5"
          />
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-medium uppercase tracking-wide text-pencil">Accent</span>
          <input
            type="color"
            aria-label="Page accent color"
            value={eff.accentColor}
            onChange={(e) => onSet('accentColor', e.target.value)}
            className="h-6 w-7 cursor-pointer rounded border border-rule/60 bg-sheet p-0.5"
          />
        </div>

        <div className="flex min-w-[140px] flex-1 items-center gap-1.5">
          <span className="text-[10px] font-medium uppercase tracking-wide text-pencil">Font</span>
          <select
            aria-label="Page font"
            value={eff.font}
            onChange={(e) => onSet('font', e.target.value as BrandConfig['font'])}
            className="h-6 min-w-0 flex-1 rounded border border-rule/60 bg-paper/50 px-1.5 text-[11px] text-ink !outline-none focus:border-ink/80"
          >
            {FONT_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>{FONT_LABELS[opt]}</option>
            ))}
          </select>
        </div>
      </div>
    </div>
  )
}

const A4_MM = { width: 210, height: 297 }
const RULER_STEP_MM = 5

/** Canva-style rulers in the workspace gutter with live cursor markers and draggable guides. */
function PageRulers({
  cursorMm,
  guides,
  draggingGuideId,
  onStartGuideCreate,
  onStartGuideDrag,
  onRemoveGuide,
  onClearGuides,
}: {
  cursorMm: { x: number; y: number } | null
  guides: { id: number; axis: 'x' | 'y'; mm: number }[]
  draggingGuideId: number | null
  onStartGuideCreate: (axis: 'x' | 'y', clientX: number, clientY: number) => void
  onStartGuideDrag: (id: number) => void
  onRemoveGuide: (id: number) => void
  onClearGuides: () => void
}) {
  const ticks = (total: number) => Array.from({ length: Math.floor(total / RULER_STEP_MM) + 1 }, (_, i) => i * RULER_STEP_MM)
  const labels = (total: number) => ticks(total).filter(mm => mm > 0 && mm < total && mm % 10 === 0)
  return <>
    {/* Top horizontal ruler — drag down to create a horizontal guide */}
    <div
      aria-hidden
      data-rulers
      title="Drag down to add a horizontal guide"
      onPointerDown={(e) => { e.preventDefault(); onStartGuideCreate('y', e.clientX, e.clientY) }}
      className="absolute left-5 right-0 top-0 z-20 h-5 cursor-ns-resize select-none border-b border-rule bg-sheet text-[8px] leading-none text-pencil"
    >
      {ticks(A4_MM.width).map(mm =>
        <span key={mm} className={`absolute bottom-0 w-px ${mm % 10 === 0 ? 'h-2 bg-pencil/60' : 'h-1 bg-pencil/30'}`}
          style={{ left: `${(mm / A4_MM.width) * 100}%` }} />)}
      {labels(A4_MM.width).map(mm =>
        <span key={`label-${mm}`} className="absolute top-1 -translate-x-1/2 tabular-nums"
          style={{ left: `${(mm / A4_MM.width) * 100}%` }}>{mm / 10}</span>)}
      {cursorMm && (
        <span
          className="pointer-events-none absolute bottom-0 top-0 w-[1.5px] bg-margin"
          style={{ left: `${(cursorMm.x / A4_MM.width) * 100}%` }}
        />
      )}
    </div>

    {/* Left vertical ruler — drag right to create a vertical guide */}
    <div
      aria-hidden
      title="Drag right to add a vertical guide"
      onPointerDown={(e) => { e.preventDefault(); onStartGuideCreate('x', e.clientX, e.clientY) }}
      className="absolute bottom-0 left-0 top-5 z-20 w-5 cursor-ew-resize select-none border-r border-rule bg-sheet text-[8px] leading-none text-pencil"
    >
      {ticks(A4_MM.height).map(mm =>
        <span key={mm} className={`absolute right-0 h-px ${mm % 10 === 0 ? 'w-2 bg-pencil/60' : 'w-1 bg-pencil/30'}`}
          style={{ top: `${(mm / A4_MM.height) * 100}%` }} />)}
      {labels(A4_MM.height).map(mm =>
        <span key={`label-${mm}`} className="absolute tabular-nums"
          style={{ top: `${(mm / A4_MM.height) * 100}%`, left: '50%', transform: 'translate(-50%, -50%) rotate(-90deg)' }}>{mm / 10}</span>)}
      {cursorMm && (
        <span
          className="pointer-events-none absolute left-0 right-0 h-[1.5px] bg-margin"
          style={{ top: `${(cursorMm.y / A4_MM.height) * 100}%` }}
        />
      )}
    </div>

    {/* Top-left corner cap — click to clear guides when any exist */}
    <button
      type="button"
      tabIndex={-1}
      aria-label={guides.length > 0 ? 'Clear all guides' : undefined}
      title={guides.length > 0 ? `Clear ${guides.length} guide${guides.length === 1 ? '' : 's'}` : undefined}
      onClick={() => { if (guides.length > 0) onClearGuides() }}
      className={`absolute left-0 top-0 z-30 flex size-5 items-center justify-center border-b border-r border-rule bg-sheet text-[8px] font-semibold text-pencil ${
        guides.length > 0 ? 'cursor-pointer hover:text-margin' : 'cursor-default'
      }`}
    >
      {guides.length > 0 ? '×' : ''}
    </button>

    {/* Draggable guide lines overlay */}
    <div aria-hidden className="pointer-events-none absolute bottom-0 left-5 right-0 top-5 z-20 overflow-hidden">
      {guides.map((g) => {
        const active = draggingGuideId === g.id
        if (g.axis === 'x') {
          const pct = `${(g.mm / A4_MM.width) * 100}%`
          return (
            <div
              key={g.id}
              title="Drag to move · Double-click or drag off page to remove"
              onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); onStartGuideDrag(g.id) }}
              onDoubleClick={(e) => { e.stopPropagation(); onRemoveGuide(g.id) }}
              style={{ left: pct }}
              className="pointer-events-auto absolute bottom-0 top-0 w-2 -translate-x-1/2 cursor-ew-resize"
            >
              <span className={`absolute bottom-0 left-1/2 top-0 w-px -translate-x-1/2 ${active ? 'bg-blue-600' : 'bg-sky-500/80'}`} />
              {active && (
                <span className="pointer-events-none absolute left-2 top-2 whitespace-nowrap rounded bg-ink px-1 py-0.5 text-[9px] font-medium tabular-nums text-sheet shadow-sm">
                  {g.mm.toFixed(1)} mm
                </span>
              )}
            </div>
          )
        }
        const pct = `${(g.mm / A4_MM.height) * 100}%`
        return (
          <div
            key={g.id}
            title="Drag to move · Double-click or drag off page to remove"
            onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); onStartGuideDrag(g.id) }}
            onDoubleClick={(e) => { e.stopPropagation(); onRemoveGuide(g.id) }}
            style={{ top: pct }}
            className="pointer-events-auto absolute left-0 right-0 h-2 -translate-y-1/2 cursor-ns-resize"
          >
            <span className={`absolute left-0 right-0 top-1/2 h-px -translate-y-1/2 ${active ? 'bg-blue-600' : 'bg-sky-500/80'}`} />
            {active && (
              <span className="pointer-events-none absolute left-2 top-2 whitespace-nowrap rounded bg-ink px-1 py-0.5 text-[9px] font-medium tabular-nums text-sheet shadow-sm">
                {g.mm.toFixed(1)} mm
              </span>
            )}
          </div>
        )
      })}
    </div>
  </>
}
