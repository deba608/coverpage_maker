/* eslint-disable @next/next/no-img-element -- next/image needs the runtime;
 * layouts must render via renderToStaticMarkup in the PDF route. */
import type { CoverImage, CoverLine, FieldDef, LayoutProps } from '@/lib/templates/types'
import { textElementProps, focusAndSelect, highlightText, textFormatStyle } from '@/lib/inlineEdit'
import { PageAttachments } from '@/lib/layouts/PageAttachments'
import { wordRegion } from '@/lib/templates/wordContent'
import { PageTextBoxes } from '@/lib/layouts/PageTextBoxes'
import './word-cover.css'

const FONT_STACKS: Record<string, string> = {
  times: "'Tinos', 'Times New Roman', Times, serif",
  serif: "Georgia, 'Times New Roman', serif",
  sans: 'Arial, Helvetica, sans-serif',
  garamond: "Garamond, 'EB Garamond', 'Tinos', serif",
}

const COVER_FONT_STACKS: Record<'times' | 'palatino', string> = {
  times: "'Tinos', 'Times New Roman', Times, serif",
  palatino: "'Palatino Linotype', 'Book Antiqua', Palatino, 'Tinos', serif",
}

/** Matches `{fieldKey}` and `^{superscript text}` in measured cover copy. */
const TOKEN_RE = /\{([A-Za-z0-9_-]+)\}|\^\{([^}]*)\}/g

const BORDER_CLASS: Record<
  string,
  'thin-thick-thin' | 'twisted' | 'double' | 'single' | 'dashed' | 'dotted' | 'thick-thin' | 'corner-accent' | 'none'
> = {
  'word-triple': 'thin-thick-thin',
  twisted: 'twisted',
  triple: 'thin-thick-thin',
  double: 'double',
  single: 'single',
  dashed: 'dashed',
  dotted: 'dotted',
  'thick-thin': 'thick-thin',
  'corner-accent': 'corner-accent',
  none: 'none',
}

/**
 * Exact Word-cover layout.
 *
 * The eight source DOCX files are fixed forms: their paragraphs sit at
 * measured millimetre positions, not in a generic vertical flow. This layout
 * renders the measured `brand.coverLines` / `coverImages` / `coverRules`
 * directly, so preview and PDF agree with the source to sub-millimetre
 * accuracy. Fields are inserted with `{fieldKey}` tokens.
 */
export function WordCover({
  brand,
  fields,
  values,
  interactive,
  editWord,
  positionHandles = interactive,
  editingKey,
  onCommitEdit,
  onCancelEdit,
}: LayoutProps) {
  const zoneProps = (id: string) => (interactive ? { 'data-zone': id } : {})

  const valueProps = (field: FieldDef) => {
    if (!interactive) return {}
    const editing = editingKey === field.key
    const base: Record<string, unknown> = { 'data-field-key': field.key }
    if (!editing) return base

    return {
      ...base,
      'data-editing': 'true',
      contentEditable: true,
      suppressContentEditableWarning: true,
      ref: focusAndSelect,
      onBlur: (e: React.FocusEvent<HTMLSpanElement>) => {
        const el = e.currentTarget
        if (el.dataset.cancelled || el.textContent === el.dataset.originalText) {
          delete el.dataset.cancelled
          onCancelEdit?.()
          return
        }
        onCommitEdit?.(field.key, (el.textContent ?? '').trim())
      },
      onKeyDown: (e: React.KeyboardEvent<HTMLSpanElement>) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          e.currentTarget.blur()
        }
        if (e.key === 'Escape') {
          e.currentTarget.dataset.cancelled = 'true'
          e.currentTarget.blur()
        }
      },
    }
  }

  const fieldsByKey = new Map(fields.map((f) => [f.key, f]))

  function renderCopy(text: string): React.ReactNode[] {
    const out: React.ReactNode[] = []
    let last = 0
    let i = 0
    for (const match of text.matchAll(TOKEN_RE)) {
      const at = match.index ?? 0
      if (at > last) out.push(text.slice(last, at))
      if (match[1]) {
        const field = fieldsByKey.get(match[1])
        if (field) {
          const value = values[field.key]?.trim()
          if (value) {
            out.push(
              <span data-token-offset={interactive ? at : undefined} key={`${field.key}-${i}`} {...valueProps(field)}>
                {wordRegion(brand, 'field:' + field.key, value, value, editWord)}
              </span>,
            )
          } else if (interactive) {
            // Preview-only hint; blank values stay blank in print and PDF.
            out.push(
              <span
                data-token-offset={interactive ? at : undefined} key={`${field.key}-${i}`}
                className="wc-placeholder"
                {...valueProps(field)}
              >
                {wordRegion(brand, 'field:' + field.key, '', '[' + field.label + ']', editWord)}
              </span>,
            )
          }
        }
      } else if (match[2] !== undefined) {
        out.push(<sup key={`sup-${i}`}>{match[2]}</sup>)
      }
      last = at + match[0].length
      i += 1
    }
    if (last < text.length) out.push(text.slice(last))
    return out
  }

  /** Lines with a field inherit that field's zone; static lines infer one. */
  function zoneFor(line: CoverLine): string {
    for (const match of line.text.matchAll(TOKEN_RE)) {
      const field = match[1] ? fieldsByKey.get(match[1]) : undefined
      if (!field) continue
      if (field.slot === 'title' || field.slot === 'subtitle') return 'title'
      return 'details'
    }
    return line.yMm < 150 ? 'title' : 'details'
  }

  const logoOverride = brand.logoWidthMm
  const logoOffsetX = brand.logoOffsetXMm ?? 0
  const logoOffsetY = brand.logoOffsetYMm ?? 0

  function imageBox(image: CoverImage) {
    const isLogo = image.src === '@logo'
    let width = image.widthMm
    let height = image.heightMm
    if (isLogo && logoOverride && logoOverride > 0) {
      const ratio = height / width
      width = logoOverride
      height = logoOverride * ratio
    }
    return {
      left: `${image.xMm + (isLogo ? logoOffsetX : 0)}mm`,
      top: `${image.yMm + (isLogo ? logoOffsetY : 0)}mm`,
      width: `${width}mm`,
      height: `${height}mm`,
    }
  }

  return (
    <div
      className="wc-page"
      data-border={BORDER_CLASS[brand.border] ?? 'none'}
      data-interactive={interactive ? '' : undefined}
      style={
        {
          '--wc-font': FONT_STACKS[brand.font] ?? FONT_STACKS.times,
          '--wc-accent': brand.accentColor ?? '#000',
          '--wc-border': brand.borderColor ?? brand.accentColor ?? '#000',
          '--wc-inset': `${brand.borderInsetMm ?? 8.47}mm`,
          '--wc-border-width': brand.borderWidthMm ? `${brand.borderWidthMm}mm` : undefined,
          '--wc-border-radius': brand.borderRadiusMm !== undefined ? `${brand.borderRadiusMm}mm` : undefined,
        } as React.CSSProperties
      }
    >
      {BORDER_CLASS[brand.border] !== 'none' && (
        <div className="wc-border" aria-hidden>
          <i className="wc-b wc-b-1" />
          <i className="wc-b wc-b-2" />
          <i className="wc-b wc-b-3" />
        </div>
      )}

      {brand.coverRules?.map((rule, i) => (
        <div
          key={`rule-${i}`}
          className="wc-rule"
          style={{
            left: `${rule.xMm}mm`,
            top: `${rule.yMm}mm`,
            width: `${rule.widthMm}mm`,
            height: `${rule.heightMm}mm`,
          }}
        />
      ))}

      {brand.coverLines?.map((line, i) => (
        <div
          key={`line-${i}`}
          className="wc-line"
          data-zone={interactive ? zoneFor(line) : undefined}
          data-line-index={interactive ? i : undefined}
          style={
            {
              left: `${line.xMm ?? 25.4}mm`,
              top: `${line.yMm}mm`,
              width: `${line.widthMm ?? 159.2}mm`,
              fontSize: `${line.sizePt}pt`,
              fontWeight: line.bold ? 700 : 400,
              fontStyle: line.italic ? 'italic' : 'normal',
              fontFamily: line.font ? COVER_FONT_STACKS[line.font] : undefined,
              ...textFormatStyle(line),
              textAlign: line.align ?? 'center',
              lineHeight: line.lineHeight ?? 1.25,
              '--wc-lh': String(line.lineHeight ?? 1.25),
              letterSpacing: line.trackingMm ? `${line.trackingMm}mm` : undefined,
            } as React.CSSProperties
          }
        >
          <span data-line-text={interactive ? '' : undefined}>{wordRegion(brand, 'line:' + i, line.text, highlightText(renderCopy(line.text), line.highlight), editWord, renderCopy)}</span>
        </div>
      ))}

      {brand.coverImages?.map((image, i) => {
        const box = imageBox(image)
        const isLogo = image.src === '@logo'
        const src = isLogo ? brand.logo : image.src
        if (!src) return null
        return (
          <div
            key={`img-${i}`}
            className="wc-img"
            style={{ left: box.left, top: box.top, width: box.width, height: box.height }}
            {...(isLogo
              ? {
                  ...zoneProps('seal'),
                  ...(positionHandles
                    ? {
                        'data-nudge': 'logo-move',
                        tabIndex: 0,
                        role: 'group',
                        'aria-label':
                          'Move the logo. Use the arrow keys; hold Shift for larger steps.',
                      }
                    : {}),
                }
              : {})}
          >
            <img src={src} alt="" draggable={false} />
            {positionHandles && isLogo && (
              <span
                className="wc-resize"
                data-drag-handle="logo"
                tabIndex={0}
                role="slider"
                aria-label="Logo width"
                aria-valuemin={20}
                aria-valuemax={120}
                aria-valuenow={brand.logoWidthMm ?? 55}
                aria-valuetext={`${brand.logoWidthMm ?? 55} millimetres`}
                title="Drag to resize, or focus and use the arrow keys"
              />
            )}
          </div>
        )
      })}
      {fields.map(field => field.position && (
        <div key={field.key} data-zone={interactive ? 'details' : undefined}
          style={{ position: 'absolute', zIndex: 5, left: `${field.position.xMm}mm`, top: `${field.position.yMm}mm`,
            maxWidth: `${210 - field.position.xMm}mm`, overflowWrap: 'anywhere', textAlign: 'left' }}>
          <span {...textElementProps(brand, 'field:' + field.key, interactive)} {...valueProps(field)}>{wordRegion(brand, 'field:' + field.key, values[field.key] || '', highlightText(values[field.key] || (interactive ? `[${field.label}]` : ''), brand.textElements?.['field:' + field.key]?.highlight), editWord)}</span>
        </div>
      ))}
      <PageAttachments brand={brand} interactive={interactive} positionHandles={positionHandles} />
      <PageTextBoxes editWord={editWord} brand={brand} interactive={interactive} positionHandles={positionHandles} />
    </div>
  )
}
