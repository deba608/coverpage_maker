import { useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { textFonts, type TextFormat } from '@/lib/templates/types'

const swatches = [
  '000000 434343 666666 999999 b7b7b7 cccccc d9d9d9 efefef f3f3f3 ffffff',
  '980000 ff0000 ff9900 ffff00 00ff00 00ffff 4a86e8 0000ff 9900ff ff00ff',
  'e6b8af f4cccc fce5cd fff2cc d9ead3 d0e0e3 c9daf8 cfe2f3 d9d2e9 ead1dc',
  'dd7e6b ea9999 f9cb9c ffe599 b6d7a8 a2c4c9 a4c2f4 9fc5e8 b4a7d6 d5a6bd',
  'cc4125 e06666 f6b26b ffd966 93c47d 76a5af 6d9eeb 6fa8dc 8e7cc3 c27ba0',
  'a61c00 cc0000 e69138 f1c232 6aa84f 45818e 3c78d8 3d85c6 674ea7 a64d79',
  '85200c 990000 b45f06 bf9000 38761d 134f5c 1155cc 0b5394 351c75 741b47',
  '5b0f00 660000 783f04 7f6000 274e13 0c343d 1c4587 073763 20124d 4c1130',
].flatMap(row => row.split(' ').map(hex => '#' + hex))

type Props = {
  page: RefObject<HTMLDivElement | null>
  selected: string[]
  revision: unknown
  onFormat: (patch: TextFormat) => void
  rulers: boolean
  onRulersChange: (open: boolean) => void
}

function hex(rgb: string) {
  const parts = rgb.match(/[\d.]+/g)
  if (!parts || parts.length < 3 || parts[3] === '0') return undefined
  return '#' + parts.slice(0, 3).map(n => Number(n).toString(16).padStart(2, '0')).join('')
}

function readFormat(node: HTMLElement): TextFormat {
  const css = getComputedStyle(node)
  const first = css.fontFamily.split(',')[0].replace(/['"]/g, '').trim()
  const pt = parseFloat(css.fontSize) * (css.fontSize.endsWith('pt') ? 1 : 0.75)
  const lsEm = parseFloat(css.letterSpacing) / parseFloat(css.fontSize)
  return {
    typeface: first === 'Tinos' ? 'Times New Roman' : textFonts.find(font => font === first),
    sizePt: Number.isFinite(pt) ? Math.round(pt * 10) / 10 : undefined,
    bold: css.fontWeight === 'bold' || Number(css.fontWeight) >= 600,
    italic: css.fontStyle === 'italic',
    underline: css.textDecoration.includes('underline'),
    align: (css.textAlign === 'start' ? 'left' : css.textAlign) as TextFormat['align'],
    color: hex(css.color),
    highlight: hex(getComputedStyle(node.querySelector(':scope > [data-highlight]') ?? node).backgroundColor),
    textTransform: (css.textTransform === 'none' ? undefined : css.textTransform) as TextFormat['textTransform'],
    letterSpacingEm: Number.isFinite(lsEm) ? Math.round(lsEm * 100) / 100 : undefined,
    lineHeight: css.lineHeight === 'normal' ? undefined : Math.round((parseFloat(css.lineHeight) / parseFloat(css.fontSize)) * 100) / 100,
  }
}

export function useSelectedFormats(
  page: RefObject<HTMLDivElement | null>,
  selected: string[],
  revision: unknown,
) {
  const [formats, setFormats] = useState<TextFormat[]>([])
  useLayoutEffect(() => {
    const nodes = page.current?.querySelectorAll<HTMLElement>('[data-element], [data-line-index], [data-textbox]')
    const next = Array.from(nodes ?? []).filter(node => {
      const id = node.dataset.element
        ?? (node.dataset.lineIndex !== undefined ? 'line/' + node.dataset.lineIndex : 'textbox/' + node.dataset.textbox)
      return selected.includes(id)
    }).map(readFormat)
    // The cascade supplies template defaults only after the preview DOM has committed.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFormats(next)
  }, [page, selected, revision])
  return formats
}

export function RulerToggleButton({
  rulers,
  onRulersChange,
}: {
  rulers: boolean
  onRulersChange: (open: boolean) => void
}) {
  return (
    <button
      type="button"
      aria-label="Rulers"
      title={rulers ? 'Hide page rulers' : 'Show page rulers'}
      aria-pressed={rulers}
      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded transition-colors hover:bg-rule/35 focus-visible:outline-2 aria-pressed:bg-ink aria-pressed:text-sheet"
      onClick={() => onRulersChange(!rulers)}
    >
      <svg aria-hidden width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="8" width="20" height="8" rx="1" />
        <path d="M6 8v3M10 8v4M14 8v3M18 8v4" />
      </svg>
    </button>
  )
}

export function TextToolbar({ page, selected, revision, onFormat, rulers, onRulersChange }: Props) {
  const formats = useSelectedFormats(page, selected, revision)
  const common = <K extends keyof TextFormat>(key: K) =>
    formats.every(f => f[key] === formats[0]?.[key]) ? formats[0]?.[key] : undefined
  const size = common('sizePt')
  const [paletteOpen, setPaletteOpen] = useState<'highlight' | 'color' | null>(null)
  const colorButton = useRef<HTMLButtonElement>(null)
  const highlightButton = useRef<HTMLButtonElement>(null)
  const palette = useRef<HTMLDivElement>(null)
  const paletteId = useId()
  useEffect(() => {
    if (!paletteOpen) return
    palette.current?.querySelector('button')?.focus({ preventScroll: true })
    function dismiss(event: Event) {
      const node = event.target as Node
      if (!palette.current?.contains(node) && !colorButton.current?.contains(node) && !highlightButton.current?.contains(node)) setPaletteOpen(null)
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setPaletteOpen(null)
        const trigger = paletteOpen === 'color' ? colorButton : highlightButton
        trigger.current?.focus()
      }
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
      document.removeEventListener('keydown', escape)
    }
  }, [paletteOpen])
  const picker = typeof window === 'undefined' ? undefined :
    (window as Window & { EyeDropper?: new () => { open(): Promise<{ sRGBHex: string }> } }).EyeDropper
  function highlight(value: string) {
    if (!paletteOpen) return
    onFormat({ [paletteOpen]: value })
    setPaletteOpen(null)
    const trigger = paletteOpen === 'color' ? colorButton : highlightButton
        trigger.current?.focus()
  }
  const [spacingOpen, setSpacingOpen] = useState(false)
  const spacingButton = useRef<HTMLButtonElement>(null)
  const spacingPanel = useRef<HTMLDivElement>(null)
  const spacingId = useId()
  useEffect(() => {
    if (!spacingOpen) return
    function dismiss(event: Event) {
      const node = event.target as Node
      if (!spacingPanel.current?.contains(node) && !spacingButton.current?.contains(node)) setSpacingOpen(false)
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') { setSpacingOpen(false); spacingButton.current?.focus() }
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
      document.removeEventListener('keydown', escape)
    }
  }, [spacingOpen])
  const textCase = common('textTransform')
  const nextCase: TextFormat['textTransform'] = textCase === 'uppercase' ? 'lowercase' : textCase === 'lowercase' ? 'capitalize' : textCase === 'capitalize' ? 'none' : 'uppercase'
  const caseLabel = textCase === 'uppercase' ? 'AA' : textCase === 'lowercase' ? 'aa' : textCase === 'capitalize' ? 'Aa' : 'Ab'

  const button = 'inline-flex h-6 w-6 shrink-0 items-center justify-center rounded transition-colors hover:bg-rule/35 focus-visible:outline-2 aria-pressed:bg-ink aria-pressed:text-sheet'
  const divider = <span aria-hidden className="mx-px h-3.5 w-px shrink-0 bg-rule" />
  return <div className="text-format-toolbar relative mb-2 min-w-0">
    <div className="flex min-w-0 flex-wrap items-center gap-0.5 rounded-md border border-rule bg-sheet p-1 text-xs">
      <fieldset disabled={!formats.length} aria-label="Text formatting"
        className="flex min-w-0 flex-1 flex-wrap items-center gap-0.5 disabled:opacity-55">
      <select aria-label="Font family" title="Font family" className="h-6 min-w-[96px] flex-1 rounded border border-rule/60 bg-paper/50 px-1.5 text-[11px] !outline-none focus:border-ink/80"
        value={common('typeface') ?? ''} onChange={e => onFormat({ typeface: e.target.value as TextFormat['typeface'] })}>
        <option value="" disabled>Font</option>
        {textFonts.map(font => <option key={font}>{font}</option>)}
      </select>
      <button type="button" className={button} title="Decrease font size" aria-label="Decrease font size" disabled={size === undefined || size <= 4}
        onClick={() => onFormat({ sizePt: Math.max(4, (size ?? 12) - 1) })}>−</button>
      <input key={JSON.stringify([selected, size])} type="number" aria-label="Selected text size" title="Font size in points"
        min={4} max={72} step="0.1" placeholder="pt" defaultValue={size ?? ''}
        className="h-6 w-7 shrink-0 rounded border border-rule/60 bg-paper/50 text-center text-[11px] tabular-nums !outline-none focus:border-ink/80 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
        onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
        onBlur={e => {
          const n = e.target.valueAsNumber
          if (n >= 4 && n <= 72 && n !== size) onFormat({ sizePt: n })
          else e.target.value = size?.toString() ?? ''
        }} />
      <button type="button" className={button} title="Increase font size" aria-label="Increase font size" disabled={size === undefined || size >= 72}
        onClick={() => onFormat({ sizePt: Math.min(72, (size ?? 12) + 1) })}>+</button>
      {divider}
      {(['bold', 'italic', 'underline'] as const).map((key, i) =>
        <button type="button" key={key} aria-label={key} title={['Bold', 'Italic', 'Underline'][i]}
          aria-pressed={common(key) ?? 'mixed'} className={button + ' text-sm ' + ['font-bold', 'italic', 'underline'][i]}
          onClick={() => onFormat({ [key]: !common(key) })}>{['B', 'I', 'U'][i]}</button>)}
      {divider}
      <button type="button" aria-label={`Text case: ${caseLabel}`} title={`Text case (${textCase ?? 'none'} → ${nextCase})`}
        className={button + ' text-[10px] font-semibold'} onClick={() => onFormat({ textTransform: nextCase })}>
        {caseLabel}
      </button>
      {divider}
      <button ref={colorButton} type="button" aria-label="Text color" title="Text color" className={button}
        aria-expanded={paletteOpen === 'color'} aria-controls={paletteId} onClick={() => setPaletteOpen(paletteOpen === 'color' ? null : 'color')}>
        <span aria-hidden className="border-b-[3px] font-semibold leading-tight" style={{ borderColor: common('color') ?? '#000000' }}>A</span>
      </button>
      <button ref={highlightButton} type="button" aria-label="Highlight" title="Highlight color" aria-expanded={paletteOpen === 'highlight'}
        aria-controls={paletteId} className={button} onClick={() => setPaletteOpen(paletteOpen === 'highlight' ? null : 'highlight')}>
        <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
          <path d="m14 3 6 5-7 8-5-4zM8 12l-2 4 3 2 4-2M6 16l-3 3h5l1-1" />
          <path d="M3 22h17" stroke={common('highlight') ?? '#9ca3af'} strokeWidth="3" />
        </svg>
      </button>
      {divider}
      {(['left', 'center', 'right', 'justify'] as const).map(align => {
        const label = align === 'justify' ? 'Justify' : 'Align ' + align
        const start = align === 'center' ? 6 : align === 'right' ? 9 : 3
        const end = align === 'justify' ? 21 : start + 12
        return <button key={align} type="button" aria-label={label} title={label}
          aria-pressed={common('align') === align} className={button} onClick={() => onFormat({ align })}>
          <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d={`M3 4h18 M${start} 9H${end} M3 14h18 M${start} 19H${end}`} />
          </svg>
        </button>
      })}
      {divider}
      <button ref={spacingButton} type="button" aria-label="Spacing" title="Letter &amp; line spacing"
        aria-expanded={spacingOpen} aria-controls={spacingId}
        className={button} onClick={() => setSpacingOpen(!spacingOpen)}>
        <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <text x="12" y="10" textAnchor="middle" fontSize="11" fontWeight="bold" fill="currentColor" stroke="none">T</text>
          <path d="M4 20h16" />
          <path d="M7 17l-3 3 3 3" />
          <path d="M17 17l3 3-3 3" />
        </svg>
      </button>
    </fieldset>
      {divider}
      <RulerToggleButton rulers={rulers} onRulersChange={onRulersChange} />
    </div>
    {spacingOpen && formats.length > 0 && <div id={spacingId} ref={spacingPanel}
      className="absolute right-6 top-full z-40 mt-1 w-56 rounded-md border border-rule bg-sheet p-2 text-xs shadow-md">
      <div className="mb-2 flex items-center justify-between">
        <label className="flex items-center gap-2">
          <span className="text-[10px] font-medium uppercase tracking-wide text-pencil">Letter</span>
          <input type="range" min={-0.1} max={0.5} step={0.01}
            value={common('letterSpacingEm') ?? 0}
            onChange={e => onFormat({ letterSpacingEm: Number(e.target.value) })}
            className="h-1 w-20 accent-ink" />
          <span className="w-10 tabular-nums text-pencil">{(common('letterSpacingEm') ?? 0).toFixed(2)}em</span>
        </label>
      </div>
      <div className="flex items-center justify-between">
        <label className="flex items-center gap-2">
          <span className="text-[10px] font-medium uppercase tracking-wide text-pencil">Line</span>
          <input type="range" min={0.8} max={3} step={0.05}
            value={common('lineHeight') ?? 1.25}
            onChange={e => onFormat({ lineHeight: Number(e.target.value) })}
            className="h-1 w-20 accent-ink" />
          <span className="w-10 tabular-nums text-pencil">{(common('lineHeight') ?? 1.25).toFixed(2)}</span>
        </label>
      </div>
    </div>}
    {paletteOpen && formats.length > 0 && <div id={paletteId} role="group" aria-label={paletteOpen === 'color' ? 'Text color options' : 'Highlight options'} ref={palette}
      className="absolute right-0 top-full z-40 mt-1 w-52 max-w-full rounded-md border border-rule bg-sheet p-1 text-xs shadow-md">
      {paletteOpen === 'highlight' && <button type="button" className="flex w-full items-center gap-1.5 rounded px-1 py-0.5 hover:bg-rule/30" onClick={() => highlight('transparent')}>
        <span aria-hidden>⊘</span> None
      </button>}
      <div className="my-1 grid grid-cols-10 gap-px border-b border-rule pb-1">
        {swatches.map(color =>
          <button key={color} type="button" title={color.toUpperCase()} aria-label={color.toUpperCase()} aria-pressed={common(paletteOpen) === color}
            className="aspect-square rounded-full border border-black/15 hover:ring-2 focus-visible:ring-2 aria-pressed:ring-2 ring-inset ring-ink"
            style={{ backgroundColor: color }} onClick={() => highlight(color)} />)}
      </div>
      <label className="flex cursor-pointer items-center justify-between px-1 py-0.5">Custom color
        <input type="color" aria-label={paletteOpen === 'color' ? 'Custom text color' : 'Highlight color'} value={common(paletteOpen) ?? (paletteOpen === 'color' ? '#000000' : '#fff176')}
          className="h-4 w-6" onChange={e => onFormat({ [paletteOpen]: e.target.value })} />
      </label>
      {picker && <button type="button" title="Pick a color from the screen" aria-label="Eyedropper"
        className={button} onClick={async () => {
          try { highlight((await new picker().open()).sRGBHex) }
          catch { /* Cancelling the eyedropper keeps the current color. */ }
        }}>
        <svg aria-hidden width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="m14 6 4 4m-3-3 4-4a2 2 0 0 1 3 3l-4 4M14 8 4 18l-1 3 3-1L16 10" />
        </svg>
      </button>}
    </div>}
  </div>
}
