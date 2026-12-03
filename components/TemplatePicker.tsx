'use client'

/* eslint-disable @next/next/no-img-element -- thumbnails are tiny static or
 * data-URI images; the optimizer buys nothing here. */
import Link from 'next/link'
import type { TemplateMeta } from '@/lib/templates/types'
import { IconCheck, IconFilePlus, IconX } from './icons'

/**
 * The template shelf: one card per template, plus the dashed "import" slot.
 * Imported templates carry a small badge and a remove control.
 */
export function TemplatePicker({
  templates,
  customIds,
  selectedId,
  onSelect,
  onDelete,
}: {
  templates: TemplateMeta[]
  customIds: Set<string>
  selectedId: string
  onSelect: (id: string) => void
  onDelete: (id: string) => void
}) {
  return (
    <div className="template-shelf">
      {templates.map((t) => {
        const selected = t.id === selectedId
        const custom = customIds.has(t.id)
        return (
          <div key={t.id} className="relative shrink-0">
            <button
              type="button"
              onClick={() => onSelect(t.id)}
              aria-pressed={selected}
              className="template-card"
            >
              <img src={t.thumbnail} alt="" width={96} height={136} />
              <p className="template-card-name">{t.name}</p>
              <p className="template-card-meta">{custom ? 'Imported' : 'Built-in'}</p>
              {selected && (
                <span className="template-check" aria-hidden>
                  <IconCheck className="h-2.5 w-2.5" />
                </span>
              )}
            </button>
            {custom && (
              <button
                type="button"
                aria-label={`Remove ${t.name}`}
                onClick={() => onDelete(t.id)}
                className="template-remove"
              >
                <IconX className="h-3 w-3" />
              </button>
            )}
          </div>
        )
      })}

      <Link href="/import" className="template-import">
        <span>
          <IconFilePlus className="mx-auto mb-2 h-5 w-5 text-ink" aria-hidden />
          <span className="block text-xs font-semibold text-ink">Import your college</span>
          <span className="mt-0.5 block text-[0.6875rem] text-muted">from a PDF</span>
        </span>
      </Link>
    </div>
  )
}
