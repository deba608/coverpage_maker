'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { BrandConfig } from '@/lib/templates/types'
import type { LayoutTab } from '@/lib/layouts/registry'
import type { BrandOverrides, LineAdjustments } from '@/lib/customize'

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
}: Props) {
  const [popover, setPopover] = useState<PopoverState | null>(null)
  const pageRef = useRef<HTMLDivElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)

  interface DragSession {
    lineIndex?: number
    mode: 'seal' | 'heading' | 'resize' | 'line'
    recorded?: boolean
    startX: number
    startY: number
    baseWidthMm: number
    baseOffsetXMm: number
    baseOffsetYMm: number
    baseTopMm: number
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
    borderInsetMm:       overrides.borderInsetMm       ?? brand.borderInsetMm       ?? 14,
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
  function getLine(index: number) {
    return { ...brand.coverLines![index], ...lineOverrides[index] }
  }

  function changeLine(index: number, changes: LineAdjustments) {
    set('linesByTemplate', {
      ...overrides.linesByTemplate,
      [templateId]: { ...lineOverrides, [index]: { ...lineOverrides[index], ...changes } },
    })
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
        .querySelectorAll<HTMLElement>(popover.lineIndex === undefined ? `[data-zone="${popover.zone}"]` : `[data-line-index="${popover.lineIndex}"]`)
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

  function handlePreviewClick(e: React.MouseEvent) {
    if (draggedRef.current) {
      draggedRef.current = false
      return
    }
    const hit = hitElement(e)
    if (hit.closest('[data-editing]')) return

    const fieldKey = hit.closest('[data-field-key]')?.getAttribute('data-field-key')
    const brandKey = hit.closest('[data-brand-key]')?.getAttribute('data-brand-key')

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
    const hasInlineFields = lineIndex !== undefined && /\{[A-Za-z0-9_]+\}/.test(getLine(lineIndex).text)
    if (!zoneId || (editorMode === 'text' && (zoneId === 'seal' || hasInlineFields))) {
      setPopover(null)
      return
    }

    // Clicking the same zone toggles the style popover off, unless we just started editing.
    if (popover?.zone === zoneId && popover.lineIndex === lineIndex && !fieldKey && !brandKey) {
      setPopover(null)
      return
    }

    const containerRect = pageRef.current!.getBoundingClientRect()
    const zoneRect = editorMode === 'page'
      ? new DOMRect(e.clientX, e.clientY, 0, 0)
      : (zoneEl ?? pageRef.current)!.getBoundingClientRect()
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

    setPopover({ zone: zoneId, lineIndex, topPx, leftPx, placement })
  }

  function handlePointerDown(e: React.PointerEvent) {
    draggedRef.current = false
    if (editorMode !== 'position' || e.button !== 0) return
    const hit = hitElement(e)
    const onHandle = !!hit.closest('[data-drag-handle="logo"]')
    const zone = hit.closest('[data-zone]')?.getAttribute('data-zone')
    const index = hit.closest<HTMLElement>('[data-line-index]')?.dataset.lineIndex
    const lineIndex = index === undefined ? undefined : Number(index)
    const line = lineIndex === undefined ? undefined : getLine(lineIndex)
    const mode: DragSession['mode'] | null = onHandle
      ? 'resize'
      : line ? 'line' : zone === 'seal'
        ? 'seal'
        : zone === 'heading'
          ? 'heading'
          : null
    if (!mode) return
    hit.closest<HTMLElement>('[data-nudge], [data-drag-handle]')?.focus({ preventScroll: true })
    e.preventDefault()
    drag.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      baseWidthMm: eff.logoWidthMm,
      lineIndex,
      baseOffsetXMm: line ? line.xMm ?? 25.4 : eff.logoOffsetXMm,
      baseOffsetYMm: line?.yMm ?? eff.logoOffsetYMm,
      baseTopMm: eff.contentTopMm,
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  function handlePointerMove(e: React.PointerEvent) {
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
    if (d.mode === 'line' && d.lineIndex !== undefined) {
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

  function handlePointerUp() {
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
    if (popover?.lineIndex !== undefined && editorMode !== 'page') {
      const index = popover.lineIndex
      const changes = { ...lineOverrides[index] }
      if (editorMode === 'text') delete changes.text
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
    if (popover?.lineIndex !== undefined && editorMode !== 'page') {
      const index = popover.lineIndex
      const line = getLine(index)
      if (editorMode === 'text') {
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
        <button type="button" onClick={() => onChange({})}
          className="flex h-6 items-center px-2 text-[11px] font-medium text-pencil transition-colors hover:bg-rule/25 hover:text-ink"
          title="Reset all to template defaults">
          Reset all
        </button>
      </div>

      <div role="group" aria-label="Preview mode" className="ml-auto inline-flex items-center overflow-hidden rounded border border-rule bg-sheet">
        {([['text', 'Edit text'], ['position', 'Position & size'], ['page', 'Page style']] as const).map(([mode, label]) => (
          <button key={mode} type="button" aria-pressed={editorMode === mode}
            className={`flex h-6 items-center px-2 text-[11px] font-medium transition-colors ${editorMode === mode ? 'bg-ink text-sheet' : 'text-pencil hover:bg-rule/25'}`}
            onClick={() => {
              drag.current = null
              draggedRef.current = false
              setPopover(null)
              onModeChange(mode)
            }}>{label}</button>
        ))}
      </div>
      </div>
      <p className="mb-2 text-xs text-pencil" aria-live="polite">
        {editorMode === 'text' ? 'Click text to edit it.' : editorMode === 'page' ? 'Click the page to change its border, margin, font, or color.' :
          'Select a section to adjust its size. Drag movable elements or enter exact measurements.'}
      </p>
      </div>
      <div className="relative w-full lg:col-start-1 lg:row-start-2">
      <div
        ref={pageRef}
        data-editor-mode={editorMode}
        className="relative w-full"
        onClick={handlePreviewClick}
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        {children}
      </div>

      {popover && (
        <div
          key={`${popover.zone}-${popover.lineIndex}-${editorMode}`}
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
