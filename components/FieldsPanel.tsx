'use client'

import { useState } from 'react'
import type { FieldDef, FieldType, SlotId, TemplateMeta } from '@/lib/templates/types'
import { customFieldKey, EXTRA_FIELD_SLOTS, type BrandOverrides } from '@/lib/customize'

type ExtraFieldType = Extract<FieldType, 'text' | 'number' | 'date'>

const TYPE_LABELS: Record<ExtraFieldType, string> = {
  text: 'Text',
  number: 'Number',
  date: 'Date',
}

/**
 * "Extra fields" panel: lets a user append template-specific fields without
 * editing the template JSON. Extra fields are optional by design - an unfilled
 * one simply prints blank (the placeholder is an editor-only hint).
 *
 * Only slots the current layout actually renders are offered. The Word cover
 * prints fields through `{fieldKey}` tokens, so that layout explains the token
 * instead of pretending a slot will position it.
 */
export function FieldsPanel({
  meta,
  overrides,
  onChange,
}: {
  meta: TemplateMeta
  overrides: BrandOverrides
  onChange: (next: BrandOverrides) => void
}) {
  const [open, setOpen] = useState(false)
  const [draftLabel, setDraftLabel] = useState('')
  const [draftType, setDraftType] = useState<ExtraFieldType>('text')
  const [draftSlot, setDraftSlot] = useState<SlotId>('details')

  const custom = overrides.fieldsByTemplate?.[meta.id] ?? []
  const slots = EXTRA_FIELD_SLOTS[meta.layout] ?? []
  const activeSlot = slots.some((slot) => slot.id === draftSlot)
    ? draftSlot
    : slots[0]?.id ?? 'details'
  const isWordCover = meta.layout === 'word-cover'

  function updateCustom(next: FieldDef[]) {
    const fieldsByTemplate = { ...overrides.fieldsByTemplate }
    if (next.length > 0) fieldsByTemplate[meta.id] = next
    else delete fieldsByTemplate[meta.id]
    onChange({ ...overrides, fieldsByTemplate })
  }

  function addField() {
    const label = draftLabel.trim()
    if (!label) return
    const field: FieldDef = {
      key: customFieldKey(label, meta.fields.map((f) => f.key)),
      label,
      type: draftType,
      slot: activeSlot,
      ...(draftType === 'text' ? { maxLength: 60 } : {}),
    }
    updateCustom([...custom, field])
    setDraftLabel('')
  }

  function patchField(key: string, changes: Partial<FieldDef>) {
    updateCustom(custom.map((field) => (field.key === key ? { ...field, ...changes } : field)))
  }

  if (slots.length === 0) return null

  return (
    <div className="mt-6 border-t border-rule pt-4">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center justify-between text-left"
      >
        <span className="text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-pencil">
          Extra fields{custom.length > 0 ? ` (${custom.length})` : ''}
        </span>
        <span className="text-sm text-pencil" aria-hidden>
          {open ? '−' : '+'}
        </span>
      </button>

      {open && (
        <div className="mt-4 space-y-3">
          <p className="text-xs text-pencil">
            Add fields this template does not already have. They are optional -
            left blank, they print blank.
          </p>

          {custom.map((field) => (
            <div
              key={field.key}
              className="space-y-2 rounded-[2px] border border-rule/60 bg-sheet/40 p-2"
            >
              <div className="flex items-end gap-2">
                <label className="min-w-0 flex-1">
                  <span className="mb-1 block text-xs font-medium text-ink">Label</span>
                  <input
                    className="field-input"
                    value={field.label}
                    aria-label={`Label for ${field.label}`}
                    onChange={(e) => patchField(field.key, { label: e.target.value })}
                  />
                </label>
                <button
                  type="button"
                  className="btn-ghost !px-2 !py-1 !text-xs text-margin"
                  onClick={() => updateCustom(custom.filter((f) => f.key !== field.key))}
                >
                  Remove
                </button>
              </div>

              {slots.length > 1 && (
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-ink">Show under</span>
                  <select
                    className="field-input"
                    value={field.slot}
                    onChange={(e) => patchField(field.key, { slot: e.target.value as SlotId })}
                  >
                    {slots.map((slot) => (
                      <option key={slot.id} value={slot.id}>
                        {slot.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {isWordCover && (
                <p className="text-[0.6875rem] text-pencil">
                  To place it, edit a line&apos;s text and insert{' '}
                  <code className="rounded bg-rule/30 px-1">{`{${field.key}}`}</code>.
                </p>
              )}
            </div>
          ))}

          <div className="space-y-2 rounded-[2px] border border-dashed border-rule p-2">
            <div className="flex flex-wrap items-end gap-2">
              <label className="min-w-0 flex-1">
                <span className="mb-1 block text-xs font-medium text-ink">New field</span>
                <input
                  className="field-input"
                  value={draftLabel}
                  placeholder="e.g. Subject code"
                  onChange={(e) => setDraftLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addField()
                    }
                  }}
                />
              </label>
              <label>
                <span className="mb-1 block text-xs font-medium text-ink">Type</span>
                <select
                  className="field-input"
                  value={draftType}
                  onChange={(e) => setDraftType(e.target.value as ExtraFieldType)}
                >
                  {(Object.keys(TYPE_LABELS) as ExtraFieldType[]).map((type) => (
                    <option key={type} value={type}>
                      {TYPE_LABELS[type]}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {slots.length > 1 && (
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-ink">Show under</span>
                <select
                  className="field-input"
                  value={activeSlot}
                  onChange={(e) => setDraftSlot(e.target.value as SlotId)}
                >
                  {slots.map((slot) => (
                    <option key={slot.id} value={slot.id}>
                      {slot.label}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <button
              type="button"
              className="btn-ghost !px-2.5 !py-1 !text-xs"
              onClick={addField}
              disabled={!draftLabel.trim()}
            >
              Add field
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
