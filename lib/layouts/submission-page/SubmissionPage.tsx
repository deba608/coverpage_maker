/* eslint-disable @next/next/no-img-element -- next/image needs the runtime;
 * layouts must render via renderToStaticMarkup in the PDF route. */
import type { FieldDef, LayoutProps } from '@/lib/templates/types'
import { fieldsInSlot } from '@/lib/templates/types'
import { focusAndSelect, highlightText, textElementProps } from '@/lib/inlineEdit'
import { PageAttachments } from '@/lib/layouts/PageAttachments'
import { wordRegion } from '@/lib/templates/wordContent'
import { PageTextBoxes } from '@/lib/layouts/PageTextBoxes'
import './submission-page.css'

const FONT_STACKS: Record<string, string> = {
  times: "'Tinos', 'Times New Roman', Times, serif",
  serif: "Georgia, 'Times New Roman', serif",
  sans: 'Arial, Helvetica, sans-serif',
  garamond: "Garamond, 'EB Garamond', 'Tinos', serif",
}

export function SubmissionPage({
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
  const subtitleFields = fieldsInSlot(brand.fieldRows ?? fields, 'subtitle')
  const leftFields = fieldsInSlot(brand.fieldRows ?? fields, 'left')
  const rightFields = fieldsInSlot(brand.fieldRows ?? fields, 'right')

  const zoneProps = (id: string) => (interactive ? { 'data-zone': id } : {})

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
    key.startsWith('field:') ? values[key.slice(6)] ?? '' : key === 'address' ? brand.address ?? ''
      : key === 'docType' ? brand.docType ?? '' : key === 'docConnector' ? brand.docConnector ?? '' : text,
    highlightText(text, brand.textElements?.[key]?.highlight), editWord)

  const show = (field: FieldDef) => {
    if (!fields.some(item => item.key === field.key)) return <span aria-hidden> </span>
    const v = values[field.key]?.trim()
    if (v) return <span {...valueProps(field)}>{marked('field:' + field.key, v)}</span>
    // Placeholder text is for the on-screen editor. The printed/exported page
    // keeps an empty value empty.
    if (!interactive) return <span {...valueProps(field)}>{marked('field:' + field.key, '')}</span>
    return (
      <span className="sp-placeholder" {...valueProps(field)}>
        {marked('field:' + field.key, `[${field.label}]`)}
      </span>
    )
  }

  const leftHeading = brand.detailsHeading ?? 'Submitted to'
  const rightHeading = brand.textElements?.rightHeading?.text ?? 'Submitted by'
  const maxRows = Math.max(leftFields.length, rightFields.length)

  return (
    <div
      className="sp-page"
      data-border={brand.border}
      data-interactive={interactive ? '' : undefined}
      style={
        {
          '--sp-font': FONT_STACKS[brand.font] ?? FONT_STACKS.times,
          '--sp-accent': brand.accentColor ?? '#000',
          '--sp-logo-width': `${brand.logoWidthMm ?? 40}mm`,
          '--sp-border-inset': `${brand.borderInsetMm ?? 10}mm`,
          '--sp-border-color': brand.borderColor ?? brand.accentColor ?? '#000',
          '--sp-border-width': brand.borderWidthMm ? `${brand.borderWidthMm}mm` : undefined,
          '--sp-border-radius': brand.borderRadiusMm !== undefined ? `${brand.borderRadiusMm}mm` : undefined,
          '--sp-institution-size': brand.institutionSizePt ? `${brand.institutionSizePt}pt` : undefined,
          '--sp-title-size': brand.titleSizePt ? `${brand.titleSizePt}pt` : undefined,
          '--sp-details-size': brand.detailsSizePt ? `${brand.detailsSizePt}pt` : undefined,
          '--sp-content-top': brand.contentTopMm ? `${brand.contentTopMm}mm` : undefined,
        } as React.CSSProperties
      }
    >
      <div className="sp-border" />
      <div className="sp-content">
        {/* ── Header: docType, connector, topic, info lines ── */}
        <div className="sp-header" {...zoneProps('title')}>
          {(brand.docType || brand.wordEntries?.docType || interactive) && (
            <p className="sp-doc-type" {...brandProps('docType')}>
              {marked('docType', brand.docType || (interactive ? '[Doc Type]' : ''))}
            </p>
          )}
          {(brand.docConnector || brand.wordEntries?.docConnector || interactive) && (
            <p className="sp-connector" {...brandProps('docConnector')}>
              {marked('docConnector', brand.docConnector || (interactive ? '[on]' : ''))}
            </p>
          )}
          {title && (
            <p className="sp-topic">{show(title)}</p>
          )}
          {subtitleFields.map((f) => (
            <p className="sp-info" key={f.key}>{show(f)}</p>
          ))}
        </div>

        {/* ── Seal in the middle ── */}
        {brand.logo && (
          <div className="sp-seal" style={{
            alignSelf: brand.logoAlign === 'left' ? 'flex-start' : brand.logoAlign === 'right' ? 'flex-end' : 'center',
            transform: `translate(${brand.logoOffsetXMm ?? 0}mm, ${brand.logoOffsetYMm ?? 0}mm)`,
          }} {...zoneProps('seal')}>
            <span
              className="sp-logo-wrap"
              {...(positionHandles
                ? {
                    'data-nudge': 'logo-move',
                    tabIndex: 0,
                    role: 'group',
                    'aria-label':
                      'Move the logo. Use the arrow keys; hold Shift for larger steps.',
                  }
                : {})}
            >
              <img className="sp-logo" src={brand.logo} alt="" draggable={false} />
              {positionHandles && (
                <span
                  className="sp-resize-handle"
                  data-drag-handle="logo"
                  tabIndex={0}
                  role="slider"
                  aria-label="Logo width"
                  aria-valuemin={20}
                  aria-valuemax={120}
                  aria-valuenow={brand.logoWidthMm ?? 40}
                  aria-valuetext={`${brand.logoWidthMm ?? 40} millimetres`}
                  title="Drag to resize, or focus and use the arrow keys"
                />
              )}
            </span>
          </div>
        )}

        {/* ── Submitted to / by - tab-aligned two columns ── */}
        {maxRows > 0 && (
          <div className="sp-submitted" {...zoneProps('details')}>
            <div className="sp-submitted-row sp-submitted-heading">
              <span className="sp-submitted-left" {...brandProps('detailsHeading')}>{marked('detailsHeading', leftHeading)}</span>
              <span className="sp-submitted-right" {...brandProps('rightHeading')}>{marked('rightHeading', rightHeading)}</span>
            </div>
            {Array.from({ length: maxRows }, (_, i) => (
              <div className="sp-submitted-row" key={i}>
                <span className="sp-submitted-left">
                  {leftFields[i] ? show(leftFields[i]) : ' '}
                </span>
                <span className="sp-submitted-right">
                  {rightFields[i] ? show(rightFields[i]) : ' '}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* ── Institution footer ── */}
        <div
          className="sp-footer"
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
            <h1 className="sp-institution" key={i} {...brandProps(`institution.${i}`)}>{marked(`institution.${i}`, line)}</h1>
          ))}
          {(brand.address || brand.wordEntries?.address || interactive) && (
            <p className="sp-address" {...brandProps('address')}>
              {marked('address', brand.address || (interactive ? '[Address]' : ''))}
            </p>
          )}
        </div>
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
