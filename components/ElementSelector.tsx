'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { TextToolbar } from './TextToolbar'
import type {
  BrandConfig,
  FieldDef,
  FieldType,
  PageAttachment,
  SlotId,
  TemplateMeta,
  TextFormat,
} from '@/lib/templates/types'
import type { LayoutTab } from '@/lib/layouts/registry'
import type { BrandOverrides, LineAdjustments } from '@/lib/customize'
import { customFieldKey, EXTRA_FIELD_SLOTS, fileToImageDataUri } from '@/lib/customize'

type ZoneId = string

const A4_WIDTH_PX = 794

/** Millimetres moved per arrow-key press on a preview handle. */
const KEY_NUDGE_MM = 0.5
const KEY_NUDGE_SHIFT_MM = 5

const FONT_OPTIONS: BrandConfig['font'][] = ['times', 'serif', 'garamond', 'sans']
const FONT_LABELS: Record<BrandConfig['font'], string> = {
  times: 'Times New Roman', serif: 'Serif', garamond: 'Garamond', sans: 'Sans-serif',
}
const BORDER_OPTIONS: BrandConfig['border'][] = ['double', 'single', 'triple', 'word-triple', 'twisted', 'none']
const BORDER_LABELS: Record<BrandConfig['border'], string> = {
  double: 'Double line',
  single: 'Single line',
  triple: 'Triple line',
  'word-triple': 'Word triple line',
  twisted: 'Word twisted line',
  none: 'No border',
}

export type EditorMode = 'text' | 'position' | 'page'

interface Props {
  templateId: string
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
  label, pressed, disabled, onClick, children,
}: {
  label: string
  pressed?: boolean
  disabled?: boolean
  onClick?: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={`flex h-7 w-7 items-center justify-center transition-colors enabled:hover:bg-rule/25 enabled:hover:text-ink disabled:cursor-not-allowed disabled:opacity-30 ${
        pressed ? 'bg-ink text-sheet' : 'text-pencil'
      }`}
    >
      {children}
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
  templateId, editorMode, onModeChange,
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
  const [newFieldSlot, setNewFieldSlot] = useState<SlotId>('details')
  const [photoError, setPhotoError] = useState<string | null>(null)

  const [boxMode, setBoxMode] = useState(false)
  const [selection, setSelection] = useState<string[]>([])
  const [textTargets, setTextTargets] = useState<string[]>([])
  const formatTargets = editorMode === 'text' ? textTargets : selection
  type Point = { x: number; y: number }
  const [box, setBox] = useState<{ start: Point; end: Point; origin: Point } | null>(null)
  const marquee = useRef<{ start: Point; additive: boolean; id?: string } | null>(null)
  const selectionSelector = '[data-element], [data-line-index], [data-nudge="logo-move"]'
  function itemId(el: HTMLElement) {
    if (el.dataset.element) return el.dataset.element
    if (el.dataset.lineIndex !== undefined) return `line/${el.dataset.lineIndex}`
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
  const activeFieldSlot = fieldSlots.some((slot) => slot.id === newFieldSlot)
    ? newFieldSlot
    : fieldSlots[0]?.id ?? 'details'
  const attachments = overrides.attachmentsByTemplate?.[templateId] ?? []
  const allFields = [...baseFields, ...customFields]

  function writeCustomFields(next: FieldDef[]) {
    const fieldsByTemplate = { ...overrides.fieldsByTemplate }
    if (next.length > 0) fieldsByTemplate[templateId] = next
    else delete fieldsByTemplate[templateId]
    onChange({ ...overrides, fieldsByTemplate })
  }

  function addField() {
    const label = newFieldLabel.trim()
    if (!label || !meta || fieldSlots.length === 0) return
    const field: FieldDef = {
      key: customFieldKey(label, allFields.map((f) => f.key)),
      label,
      type: newFieldType,
      slot: activeFieldSlot,
      ...(newFieldType === 'text' ? { maxLength: 60 } : {}),
    }
    writeCustomFields([...customFields, field])
    setNewFieldLabel('')
  }

  function removeField(key: string) {
    if (customFields.some((field) => field.key === key)) {
      writeCustomFields(customFields.filter((field) => field.key !== key))
      return
    }
    const next = { ...overrides.hiddenFieldsByTemplate }
    next[templateId] = [...hiddenFields, key]
    onChange({ ...overrides, hiddenFieldsByTemplate: next })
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
    onChange({ ...overrides, attachmentsByTemplate })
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

  async function insertPhoto(file: File | undefined) {
    if (!file) return
    setPhotoError(null)
    try {
      const image = await fileToImageDataUri(file, 900)
      const ratio = image.height / image.width
      const widthMm = Math.min(80, 210 - 20)
      const heightMm = Math.min(120, widthMm * ratio)
      const attachment: PageAttachment = {
        id: `photo-${Date.now().toString(36)}`,
        src: image.src,
        xMm: Math.round(((210 - widthMm) / 2) * 10) / 10,
        yMm: Math.round(Math.max(15, 297 - heightMm - 20) * 10) / 10,
        widthMm: Math.round(widthMm * 10) / 10,
        heightMm: Math.round(heightMm * 10) / 10,
      }
      writeAttachments([...attachments, attachment])
      setTool(null)
      onModeChange('position')
    } catch (e) {
      setPhotoError(e instanceof Error ? e.message : 'Could not read that image')
    } finally {
      if (photoInputRef.current) photoInputRef.current.value = ''
    }
  }

  /** Styling resets leave user content (fields, hidden fields, photos) intact. */
  function resetStyling() {
    const content: BrandOverrides = {}
    if (overrides.fieldsByTemplate) content.fieldsByTemplate = overrides.fieldsByTemplate
    if (overrides.hiddenFieldsByTemplate) content.hiddenFieldsByTemplate = overrides.hiddenFieldsByTemplate
    if (overrides.attachmentsByTemplate) content.attachmentsByTemplate = overrides.attachmentsByTemplate
    onChange(content)
  }

  function formatSelection(patch: TextFormat) {
    const lines = { ...lineOverrides }
    const items = { ...elements }
    for (const id of formatTargets) {
      if (id === 'logo') continue
      if (id.startsWith('line/')) {
        const index = Number(id.slice(5))
        lines[index] = { ...lines[index], ...patch }
      } else {
        items[id] = { ...brand.textElements?.[id], ...items[id], ...patch }
      }
    }
    patchOverrides({
      linesByTemplate: { ...overrides.linesByTemplate, [templateId]: lines },
      elementsByTemplate: { ...overrides.elementsByTemplate, [templateId]: items },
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
    const hit = hitElement(e)
    if (hit.closest('[data-editing]')) return

    const deleteAttachment = hit.closest<HTMLElement>('[data-attachment-delete]')
    if (deleteAttachment) {
      e.stopPropagation()
      removeAttachment(Number(deleteAttachment.dataset.attachmentDelete))
      setPopover(null)
      return
    }

    const fieldKey = hit.closest('[data-field-key]')?.getAttribute('data-field-key')
    const brandKey = hit.closest('[data-brand-key]')?.getAttribute('data-brand-key')

    if (editorMode === 'text') {
      const node = textElement(hit) ?? hit.closest<HTMLElement>('[data-line-index]')
      setTextTargets(node ? [itemId(node)] : [])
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
    if (editorMode === 'text' || selection.length || boxMode) return
    const hit = hitElement(e)
    if (hit.closest('[data-editing]')) return
    if (hit.closest('[data-attachment], [data-attachment-delete]')) return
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
    draggedRef.current = false
    if (editorMode !== 'position' || e.button !== 0) return
    const hit = hitElement(e)
    if (hit.closest('[data-editing]')) return
    if (hit.closest('[data-attachment-delete]')) return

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
    if (d.mode === 'attachment' && d.attachmentIndex !== undefined) {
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
      if (right - left + bottom - top > 4) {
        const hits = Array.from(pageRef.current!.querySelectorAll<HTMLElement>(selectionSelector))
          .filter(el => {
            const r = el.getBoundingClientRect()
            return r.width && r.height && r.right >= left && r.left <= right && r.bottom >= top && r.top <= bottom
          }).map(itemId)
        setSelection(previous => Array.from(new Set([...(additive ? previous : []), ...hits])))
      } else if (id) {
        setSelection(previous => previous.includes(id) ? previous.filter(key => key !== id) : [...previous, id])
      } else if (!additive) setSelection([])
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
    page: ['border', 'borderInsetMm', 'accentColor', 'font'],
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
      <div className="space-y-1">
        <Row>
          <Field label="Border">
            <SelInput value={eff.border} options={BORDER_OPTIONS} labels={BORDER_LABELS} width="w-28"
              onChange={(v) => set('border', v)} />
          </Field>
          <Field label="Margin">
            <NumInput value={eff.borderInsetMm} min={2} max={40} unit="mm"
              onChange={(v) => set('borderInsetMm', v)} />
          </Field>
          <Field label="Color">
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

  return (
    <div className="relative lg:contents">
      <div className="lg:col-start-1 lg:row-start-1">
      {/* ── Toolbar: undo / redo / reset ── */}
      <div className="mb-2 flex flex-wrap items-center gap-2">
      <div className="flex items-center overflow-hidden rounded border border-rule bg-sheet w-fit"
        role="group" aria-label="Edit history">
        <button type="button" onClick={onUndo} disabled={!canUndo}
          className="flex h-6 items-center gap-1 px-2 text-[11px] font-medium text-pencil transition-colors enabled:hover:bg-rule/25 enabled:hover:text-ink disabled:cursor-not-allowed disabled:opacity-30"
          title="Undo (Ctrl+Z)">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 14 4 9l5-5" />
            <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
          </svg>
          Undo
        </button>
        <span className="h-4 w-px bg-rule" aria-hidden="true" />
        <button type="button" onClick={onRedo} disabled={!canRedo}
          className="flex h-6 items-center gap-1 px-2 text-[11px] font-medium text-pencil transition-colors enabled:hover:bg-rule/25 enabled:hover:text-ink disabled:cursor-not-allowed disabled:opacity-30"
          title="Redo (Ctrl+Y)">
          Redo
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m15 14 5-5-5-5" />
            <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
          </svg>
        </button>
        <span className="h-4 w-px bg-rule" aria-hidden="true" />
        <button type="button" onClick={() => onChange(overrides.fieldsByTemplate ? { fieldsByTemplate: overrides.fieldsByTemplate } : {})}
          className="flex h-6 items-center px-2 text-[11px] font-medium text-pencil transition-colors hover:bg-rule/25 hover:text-ink"
          title="Reset all styling to template defaults">
          Reset all
        </button>
      </div>

      <div role="group" aria-label="Preview mode" className="ml-auto inline-flex items-center overflow-hidden rounded border border-rule bg-sheet">
        {([['text', 'Edit text'], ['position', 'Position & size'], ['page', 'Page style']] as const).map(([mode, label]) => (
          <button key={mode} type="button" aria-pressed={editorMode === mode}
            className={`flex h-6 items-center px-2 text-[11px] font-medium transition-colors ${editorMode === mode ? 'bg-ink text-sheet' : 'text-pencil hover:bg-rule/25'}`}
            onClick={() => {
              setSelection([])
              setTextTargets([])
              setBoxMode(false)
              drag.current = null
              draggedRef.current = false
              setPopover(null)
              onModeChange(mode)
            }}>{label}</button>
        ))}
      </div>
      </div>
      {editorMode === 'position' && <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
        <button type="button" className="btn-ghost !px-2 !py-1" aria-pressed={boxMode}
          onClick={() => { setBoxMode(!boxMode); setPopover(null) }}>
          {boxMode ? 'Box select on' : 'Box select'}
        </button>
        {selection.length > 0 && <>
          <span aria-live="polite">{selection.length} selected</span>
          <button type="button" className="underline" onClick={() => setSelection([])}>Clear selection</button>
        </>}
      </div>}
      {(editorMode === 'text' || (editorMode === 'position' && selection.some(id => id !== 'logo'))) &&
        <TextToolbar page={pageRef} selected={formatTargets} revision={children} onFormat={formatSelection} />}
      <p className="mb-2 text-xs text-pencil" aria-live="polite">
        {editorMode === 'text' ? 'Click a text block to edit its wording or format the whole block.' : editorMode === 'page' ? 'Click the page to change its border, margin, font, or color. Double-click text to edit it.' :
          'Click an item to position or resize it. Shift-click to select multiple items, or use Box select and drag a rectangle. Drag selected items together. Double-click text to edit it.'}
      </p>
      </div>
      <div className="relative w-full lg:col-start-1 lg:row-start-2">
      <div
        ref={pageRef}
        data-editor-mode={editorMode}
        style={{ touchAction: boxMode ? 'none' : undefined }}
        className="relative w-full"
        onClick={handlePreviewClick}
        onDoubleClick={handleDoubleClick}
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => { drag.current = null; marquee.current = null; setBox(null) }}
      >
        {children}
        {box && <div aria-hidden className="pointer-events-none absolute z-20 border border-blue-600 bg-blue-500/15"
          style={{
            left: Math.min(box.start.x, box.end.x) - box.origin.x,
            top: Math.min(box.start.y, box.end.y) - box.origin.y,
            width: Math.abs(box.start.x - box.end.x), height: Math.abs(box.start.y - box.end.y),
          }} />}
      </div>

      {popover && (
        <div
          key={`${popover.elementKey}-${popover.zone}-${popover.lineIndex}-${editorMode}`}
          ref={popoverRef}
          className="absolute z-30 w-80 max-w-[calc(100%_-_1rem)] rounded-md border border-rule bg-sheet/95 px-2.5 py-2 shadow-md backdrop-blur-sm text-[11px]"
          style={{
            top: popover.topPx,
            left: popover.leftPx,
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
