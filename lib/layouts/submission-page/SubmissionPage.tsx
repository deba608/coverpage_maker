/* eslint-disable @next/next/no-img-element -- next/image needs the runtime;
 * layouts must render via renderToStaticMarkup in the PDF route. */
import type { FieldDef, LayoutProps } from '@/lib/templates/types'
import { fieldsInSlot } from '@/lib/templates/types'
import { focusAndSelect } from '@/lib/inlineEdit'
import './submission-page.css'

const FONT_STACKS: Record<string, string> = {
  times: "'Tinos', 'Times New Roman', Times, serif",
  serif: "'Tinos', Georgia, 'Times New Roman', serif",
  sans: 'Arial, Helvetica, sans-serif',
  garamond: "Garamond, 'EB Garamond', 'Tinos', serif",
}

/**
 * Standard Indian university assignment / term-paper coverpage:
 * - Document type + topic at top
 * - Two-column "Submitted to / Submitted by" in middle
 * - University seal + institution block at bottom
 *
 * Pure function — no hooks, no browser APIs.
 */
export function SubmissionPage({
  brand,
  fields,
  values,
  interactive,
  editingKey,
  onCommitEdit,
  onCancelEdit,
}: LayoutProps) {
  const title = fieldsInSlot(fields, 'title')[0]
  const subtitle = fieldsInSlot(fields, 'subtitle')[0]
  const leftFields = fieldsInSlot(fields, 'left')
  const rightFields = fieldsInSlot(fields, 'right')

  const zoneProps = (id: string) => (interactive ? { 'data-zone': id } : {})

  const valueProps = (field: FieldDef) => {
    if (!interactive) return {}
    const editing = interactive && editingKey === field.key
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
        if (el.dataset.cancelled) {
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

  const show = (field: FieldDef) => {
    const v = values[field.key]?.trim()
    return v ? (
      <span {...valueProps(field)}>{v}</span>
    ) : (
      <span className="sp-placeholder" {...valueProps(field)}>
        [{field.label}]
      </span>
    )
  }

  const fit = (key: string | undefined, mid: number, long: number) => {
    const len = (key ? values[key]?.trim() : '')?.length ?? 0
    return len > long ? ' sp-fit-sm' : len > mid ? ' sp-fit-md' : ''
  }

  const leftHeading = brand.detailsHeading !== undefined && brand.detailsHeading !== ''
    ? brand.detailsHeading
    : 'Submitted to'
  const rightHeading = 'Submitted by'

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
          '--sp-border-inset': `${brand.borderInsetMm ?? 12}mm`,
          '--sp-institution-size': brand.institutionSizePt ? `${brand.institutionSizePt}pt` : undefined,
          '--sp-title-size': brand.titleSizePt ? `${brand.titleSizePt}pt` : undefined,
          '--sp-details-size': brand.detailsSizePt ? `${brand.detailsSizePt}pt` : undefined,
          '--sp-content-top': brand.contentTopMm ? `${brand.contentTopMm}mm` : undefined,
        } as React.CSSProperties
      }
    >
      <div className="sp-border" />
      <div className="sp-content">
        {/* Title section at top */}
        <div {...zoneProps('title')}>
          {title && (
            <p className={`sp-title${fit(title.key, 30, 50)}`}>
              {show(title)}
            </p>
          )}
          {subtitle && (
            <p className="sp-subtitle">
              {show(subtitle)}
            </p>
          )}
        </div>

        {/* Two-column section in middle */}
        {(leftFields.length > 0 || rightFields.length > 0) && (
          <div className="sp-columns" {...zoneProps('details')}>
            {leftFields.length > 0 && (
              <div className="sp-col">
                <p className="sp-col-heading">{leftHeading}</p>
                {leftFields.map((f) => (
                  <p className="sp-col-field" key={f.key}>{show(f)}</p>
                ))}
              </div>
            )}
            {rightFields.length > 0 && (
              <div className="sp-col">
                <p className="sp-col-heading">{rightHeading}</p>
                {rightFields.map((f) => (
                  <p className="sp-col-field" key={f.key}>{show(f)}</p>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Institution block at bottom */}
        <div className="sp-footer" {...zoneProps('heading')}>
          {brand.logo && (
            <div className="sp-logo-band" {...zoneProps('seal')}>
              <span className="sp-logo-wrap">
                <img className="sp-logo" src={brand.logo} alt="" draggable={false} />
                {interactive && <span className="sp-resize-handle" data-drag-handle="logo" />}
              </span>
            </div>
          )}
          {brand.institution.map((line, i) => (
            <h1 className="sp-institution" key={i}>
              {line}
            </h1>
          ))}
          {brand.address && <p className="sp-address">{brand.address}</p>}
        </div>
      </div>
    </div>
  )
}
