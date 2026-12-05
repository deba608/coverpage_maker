import { useLayoutEffect, useState, type RefObject } from 'react'
import { textFonts, type TextFormat } from '@/lib/templates/types'

type Props = {
  page: RefObject<HTMLDivElement | null>
  selected: string[]
  revision: unknown
  onFormat: (patch: TextFormat) => void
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
  return {
    typeface: first === 'Tinos' ? 'Times New Roman' : textFonts.find(font => font === first),
    sizePt: Number.isFinite(pt) ? Math.round(pt * 10) / 10 : undefined,
    bold: css.fontWeight === 'bold' || Number(css.fontWeight) >= 600,
    italic: css.fontStyle === 'italic',
    underline: css.textDecoration.includes('underline'),
    align: (css.textAlign === 'start' ? 'left' : css.textAlign) as TextFormat['align'],
    color: hex(css.color),
    highlight: hex(getComputedStyle(node.querySelector(':scope > [data-highlight]') ?? node).backgroundColor),
  }
}

export function TextToolbar({ page, selected, revision, onFormat }: Props) {
  const [formats, setFormats] = useState<TextFormat[]>([])
  useLayoutEffect(() => {
    const nodes = page.current?.querySelectorAll<HTMLElement>('[data-element], [data-line-index]')
    const formats = Array.from(nodes ?? []).filter(node =>
      selected.includes(node.dataset.element ?? 'line/' + node.dataset.lineIndex)).map(readFormat)
    // The cascade supplies template defaults only after the preview DOM has committed.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFormats(formats)
  }, [page, selected, revision])
  const common = <K extends keyof TextFormat>(key: K) =>
    formats.every(f => f[key] === formats[0]?.[key]) ? formats[0]?.[key] : undefined
  const size = common('sizePt')
  const button = 'h-7 min-w-7 rounded px-1.5 hover:bg-rule/30 aria-pressed:bg-ink aria-pressed:text-sheet'
  return <fieldset disabled={!formats.length} aria-label="Text formatting"
    className="mb-2 flex min-w-0 flex-wrap items-center gap-1 rounded-md border border-rule bg-sheet p-1 text-xs disabled:opacity-55">
    <select aria-label="Font family" className="h-7 max-w-32 rounded border border-rule px-1"
      value={common('typeface') ?? ''} onChange={e => onFormat({ typeface: e.target.value as TextFormat['typeface'] })}>
      <option value="" disabled>Font</option>
      {textFonts.map(font => <option key={font}>{font}</option>)}
    </select>
    <button type="button" className={button} aria-label="Decrease font size" disabled={size === undefined || size <= 4}
      onClick={() => onFormat({ sizePt: Math.max(4, (size ?? 12) - 1) })}>−</button>
    <input key={JSON.stringify([selected, size])} type="number" aria-label="Selected text size" title="Font size in points"
      min={4} max={72} step="0.1" placeholder="pt" defaultValue={size ?? ''}
      className="h-7 w-14 rounded border border-rule px-1 text-center"
      onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
      onBlur={e => {
        const n = e.target.valueAsNumber
        if (n >= 4 && n <= 72 && n !== size) onFormat({ sizePt: n })
        else e.target.value = size?.toString() ?? ''
      }} />
    <button type="button" className={button} aria-label="Increase font size" disabled={size === undefined || size >= 72}
      onClick={() => onFormat({ sizePt: Math.min(72, (size ?? 12) + 1) })}>+</button>
    {(['bold', 'italic', 'underline'] as const).map((key, i) =>
      <button type="button" key={key} aria-label={key} title={key}
        aria-pressed={common(key) ?? 'mixed'} className={button + ' ' + ['font-bold', 'italic', 'underline'][i]}
        onClick={() => onFormat({ [key]: !common(key) })}>{['B', 'I', 'U'][i]}</button>)}
    {(['color', 'highlight'] as const).map(key => {
      const label = key === 'color' ? 'Text color' : 'Highlight color'
      const value = common(key) ?? (key === 'color' ? '#000000' : '#fff176')
      return <div key={key} className="flex items-center rounded border border-rule">
        <button type="button" className={button} aria-label={'Apply ' + label.toLowerCase()} title={'Apply ' + label.toLowerCase()}
          onClick={() => onFormat({ [key]: value })}><span style={key === 'color' ? { borderBottom: '3px solid ' + value } : { background: value, color: '#171717' }}>{key === 'color' ? 'A' : 'ab'}</span></button>
        <input type="color" aria-label={label} title={label} value={value} className="mr-1 h-5 w-5 cursor-pointer"
          onChange={e => onFormat({ [key]: e.target.value })} />
      </div>
    })}
    <button type="button" className={button} onClick={() => onFormat({ highlight: 'transparent' })}>Clear highlight</button>
    <select className="h-7 rounded border border-rule px-1" aria-label="Text alignment" value={common('align') || ''}
      onChange={e => onFormat({ align: e.target.value as TextFormat['align'] })}>
      <option value="" disabled>Alignment</option>
      {(['left', 'center', 'right', 'justify'] as const).map(a => <option value={a} key={a}>{a === 'justify' ? 'Justify' : 'Align ' + a}</option>)}
    </select>
  </fieldset>
}
