/* eslint-disable @next/next/no-img-element -- next/image needs the runtime;
 * layouts must render via renderToStaticMarkup in the PDF route. */
import type { FieldDef, LayoutProps } from '@/lib/templates/types'
import { fieldsInSlot } from '@/lib/templates/types'
import { focusAndSelect, highlightText, textElementProps } from '@/lib/inlineEdit'
import { PageAttachments } from '@/lib/layouts/PageAttachments'
import { wordRegion } from '@/lib/templates/wordContent'
import { PageTextBoxes } from '@/lib/layouts/PageTextBoxes'
import './classic-seal.css'

// Tinos leads the serif stacks: it is metric-compatible with Times New Roman
// and self-hosted, so dev machines, the preview, and the Vercel lambda (which
// has no MS fonts at all) all shape text identically.
const FONT_STACKS: Record<string, string> = {
  times: "'Tinos', 'Times New Roman', Times, serif",
  serif: "Georgia, 'Times New Roman', serif",
  sans: 'Arial, Helvetica, sans-serif',
  garamond: "Garamond, 'EB Garamond', 'Tinos', serif",
}

const LOGO_ALIGN_JUSTIFY: Record<'left' | 'center' | 'right', string> = {
  left: 'flex-start',
  center: 'center',
  right: 'flex-end',
}

/**
 * Centred institution block, seal, document title, and a boxed "Submitted By"
 * details table. The classic Indian college coverpage.
 *
 * Pure function of its props - no hooks, no browser APIs - because the PDF
 * route renders it with renderToStaticMarkup on the server.
 */
export function ClassicSeal({
  brand,
  fields,
  values,
  interactive,
  editWord,
  positionHandles = interactive,
  editingKey,
  onCommitEdit,
  onCancelEdit,
  editingBrandKey,
  onCommitBrandEdit,
  onCancelBrandEdit,
}: LayoutProps) {
  const title = fieldsInSlot(brand.fieldRows ?? fields, 'title')[0]
  const subtitle = fieldsInSlot(brand.fieldRows ?? fields, 'subtitle')[0]
  const details = fieldsInSlot(brand.fieldRows ?? fields, 'details')

  /** Region tag for the editor's click delegation; absent on the PDF path. */
  const zoneProps = (id: string) => (interactive ? { 'data-zone': id } : {})

  /**
   * Props for one field-value node. Interactive mode tags every value with
   * data-field-key (the double-click target); the field being edited also
   * becomes a contentEditable. Handlers are plain DOM callbacks - no hooks -
   * so the layout keeps its renderToStaticMarkup purity contract.
   */
  const valueProps = (field: FieldDef) => {
    const element = textElementProps(brand, 'field:' + field.key, interactive)
    if (!interactive) return element
    const editing = interactive && editingKey === field.key
    const base: Record<string, unknown> = { ...element, 'data-field-key': field.key }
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
        // Enter must not inject a newline into a single-line value.
        if (e.key === 'Enter') {
          e.preventDefault()
          e.currentTarget.blur() // routes through the single commit path
        }
        if (e.key === 'Escape') {
          // Flag read by onBlur so the typed junk is discarded, not committed
          // by the blur that removing the editor triggers.
          e.currentTarget.dataset.cancelled = 'true'
          e.currentTarget.blur()
        }
      },
    }
  }

  const brandProps = (key: string) => {
    const element = textElementProps(brand, key, interactive)
    if (!interactive) return element
    const editing = editingBrandKey === key
    const base: Record<string, unknown> = { ...element, 'data-brand-key': key }
    if (!editing) return base

    return {
      ...base,
      'data-editing': 'true',
      contentEditable: true,
      suppressContentEditableWarning: true,
      ref: focusAndSelect,
      onBlur: (e: React.FocusEvent<HTMLElement>) => {
        const el = e.currentTarget
        if (el.dataset.cancelled || el.textContent === el.dataset.originalText) {
          delete el.dataset.cancelled
          onCancelBrandEdit?.()
          return
        }
        onCommitBrandEdit?.(key, (el.textContent ?? '').trim())
      },
      onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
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

  const marked = (key: string, text: string) => wordRegion(brand, key,
    key.startsWith('field:') ? values[key.slice(6)] ?? '' : key === 'address' ? brand.address ?? '' : text,
    highlightText(text, brand.textElements?.[key]?.highlight), editWord)

  const show = (field: FieldDef) => {
    if (!fields.some(item => item.key === field.key)) return <span aria-hidden> </span>
    const v = values[field.key]?.trim()
    if (v) return <span {...valueProps(field)}>{marked('field:' + field.key, v)}</span>
    // The bracketed label is an editor hint only. Print and PDF keep the field
    // blank so a coverpage never ships with "[Name]" printed on it.
    if (!interactive) return <span {...valueProps(field)}>{marked('field:' + field.key, '')}</span>
    return (
      <span className="cs-placeholder" {...valueProps(field)}>
        {marked('field:' + field.key, `[${field.label}]`)}
      </span>
    )
  }

  // SSR can't measure text, so long values step the font down by character
  // count instead of overflowing their box. Thresholds tuned against Tinos at
  // the details box's 95mm value column and the full-width title line.
  const fit = (key: string | undefined, mid: number, long: number) => {
    const len = (key ? values[key]?.trim() : '')?.length ?? 0
    return len > long ? ' cs-fit-sm' : len > mid ? ' cs-fit-md' : ''
  }

  return (
    <div
      className="cs-page"
      data-border={brand.border}
      data-interactive={interactive ? '' : undefined}
      style={
        {
          '--cs-font': FONT_STACKS[brand.font] ?? FONT_STACKS.times,
          '--cs-accent': brand.accentColor ?? '#000',
          '--cs-logo-width': `${brand.logoWidthMm ?? 55}mm`,
          '--cs-logo-align': LOGO_ALIGN_JUSTIFY[brand.logoAlign ?? 'center'] ?? 'center',
          '--cs-logo-offset-y': `${brand.logoOffsetYMm ?? 0}mm`,
          '--cs-logo-offset-x': `${brand.logoOffsetXMm ?? 0}mm`,
          '--cs-border-inset': `${brand.borderInsetMm ?? 14}mm`,
          '--cs-border-color': brand.borderColor ?? brand.accentColor ?? '#000',
          '--cs-border-width': brand.borderWidthMm ? `${brand.borderWidthMm}mm` : undefined,
          '--cs-border-radius': brand.borderRadiusMm !== undefined ? `${brand.borderRadiusMm}mm` : undefined,
          '--cs-institution-size': brand.institutionSizePt ? `${brand.institutionSizePt}pt` : undefined,
          '--cs-title-size': brand.titleSizePt ? `${brand.titleSizePt}pt` : undefined,
          '--cs-details-size': brand.detailsSizePt ? `${brand.detailsSizePt}pt` : undefined,
          '--cs-content-top': brand.contentTopMm ? `${brand.contentTopMm}mm` : undefined,
        } as React.CSSProperties
      }
    >
      <div className="cs-border" />
      <div className="cs-content">
        {/* data-zone tags drive click-to-edit in the preview (interactive
            mode only); the PDF renders without them. Subtitle shares the
            title tab - the panel controls are identical. */}
        <div
          {...zoneProps('heading')}
          {...(positionHandles
            ? {
                'data-nudge': 'content-top',
                tabIndex: 0,
                role: 'group',
                'aria-label':
                  'Move the heading block up or down. Use the up and down arrow keys; hold Shift for larger steps.',
              }
            : {})}
        >
          {brand.institution.map((line, i) => (
            <h1 className="cs-institution" key={i} {...brandProps(`institution.${i}`)}>
              {marked(`institution.${i}`, line)}
            </h1>
          ))}
          {(brand.address || brand.wordEntries?.address || interactive) && (
            <p className="cs-address" {...brandProps('address')}>
              {marked('address', brand.address || (interactive ? '[Address]' : ''))}
            </p>
          )}
        </div>

        <div className="cs-logo-band" {...zoneProps('seal')}>
          {/* The wrap shrink-wraps the image so the resize handle rides its
              corner without disturbing flex alignment or printed geometry. */}
          <span
            className="cs-logo-wrap"
            {...(positionHandles && brand.logo
              ? {
                  'data-nudge': 'logo-move',
                  tabIndex: 0,
                  role: 'group',
                  'aria-label':
                    'Move the logo. Use the arrow keys; hold Shift for larger steps.',
                }
              : {})}
          >
            {brand.logo && (
              <img className="cs-logo" src={brand.logo} alt="" draggable={false} />
            )}
            {positionHandles && brand.logo && (
              <span
                className="cs-resize-handle"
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
          </span>
        </div>

        {title && (
          <p className={`cs-title${fit(title.key, 26, 36)}`} {...zoneProps('title')}>
            {show(title)}
          </p>
        )}
        {subtitle && (
          <p className={`cs-subtitle${fit(subtitle.key, 26, 36)}`} {...zoneProps('title')}>
            {show(subtitle)}
          </p>
        )}

        {details.length > 0 && (
          <div className="cs-details" {...zoneProps('details')}>
            {(brand.detailsHeading ?? 'Submitted By :-') !== '' && (
              <p className="cs-details-heading" {...brandProps('detailsHeading')}>
                {marked('detailsHeading', brand.detailsHeading ?? 'Submitted By :-')}
              </p>
            )}
            <table className="cs-details-table">
              <tbody>
                {details.map((f) => (
                  <tr key={f.key} style={fields.some(item => item.key === f.key) ? undefined : { visibility: 'hidden' }}>
                    <th scope="row" className="cs-details-label"><span {...brandProps(`label:${f.key}`)}>{marked(`label:${f.key}`, brand.textElements?.[`label:${f.key}`]?.text ?? f.label)}</span></th>
                    <td className="cs-details-colon"><span {...brandProps(`separator:${f.key}`)}>{marked(`separator:${f.key}`, brand.textElements?.[`separator:${f.key}`]?.text ?? ':')}</span></td>
                    <td className={`cs-details-value${fit(f.key, 18, 26)}`}>{show(f)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {fields.map(field => field.position && (
        <div key={field.key} data-zone={interactive ? 'details' : undefined}
          style={{ position: 'absolute', zIndex: 5, left: `${field.position.xMm}mm`, top: `${field.position.yMm}mm`,
            maxWidth: `${210 - field.position.xMm}mm`, overflowWrap: 'anywhere', textAlign: 'left' }}>
          {show(field)}
        </div>
      ))}
      <PageAttachments brand={brand} interactive={interactive} positionHandles={positionHandles} />
      <PageTextBoxes editWord={editWord} brand={brand} interactive={interactive} positionHandles={positionHandles} />
    </div>
  )
}
