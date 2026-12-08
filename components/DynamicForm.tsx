'use client'

import { useState } from 'react'
import type { FieldOverride } from '@/lib/customize'
import type { FieldDef, TemplateValues } from '@/lib/templates/types'

/**
 * Renders one input per FieldDef. Knows nothing about layouts or any specific
 * template - the schema drives everything, which is what lets a new template
 * ship as JSON only.
 */
export function DynamicForm({
  fields,
  values,
  onChange,
  onEditField,
  onDeleteField,
  deletedFields,
  onRestoreField,
}: {
  fields: readonly FieldDef[]
  values: TemplateValues
  onChange: (values: TemplateValues) => void
  onEditField?: (key: string, patch: FieldOverride) => void
  onDeleteField?: (key: string) => void
  deletedFields?: readonly FieldDef[]
  onRestoreField?: (key: string) => void
}) {
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const set = (key: string, value: string) => onChange({ ...values, [key]: value })

  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => e.preventDefault()}>
      {fields.map((field) => {
        const id = `field-${field.key}`
        const isEditing = editingKey === field.key && Boolean(onEditField)
        return (
          <div key={field.key}>
            <div className="mb-1 flex items-center gap-2">
              <label htmlFor={id} className="min-w-0 flex-1 text-[0.8125rem] font-semibold text-ink">
                {field.label}
                {field.required && <span className="text-margin"> *</span>}
              </label>
              {onEditField && (
                <button
                  type="button"
                  aria-label={`Edit ${field.label}`}
                  title={`Modify ${field.label}`}
                  onClick={() => setEditingKey(isEditing ? null : field.key)}
                  className="text-[11px] text-pencil/70 transition-colors hover:text-ink"
                >
                  {isEditing ? 'Done' : 'Edit'}
                </button>
              )}
              {onDeleteField && (
                <button
                  type="button"
                  aria-label={`Delete ${field.label}`}
                  title={`Delete ${field.label}`}
                  onClick={() => {
                    if (isEditing) setEditingKey(null)
                    onDeleteField(field.key)
                  }}
                  className="text-[11px] text-pencil/70 transition-colors hover:text-margin"
                >
                  Delete
                </button>
              )}
            </div>

            {isEditing && onEditField && (
              <div className="mb-2 space-y-2 rounded-[2px] border border-rule bg-sheet/70 p-2.5 text-xs">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-0.5 block text-[10px] font-medium uppercase tracking-wide text-pencil">
                      Field label
                    </span>
                    <input
                      type="text"
                      className="field-input !py-1 !text-xs"
                      value={field.label}
                      maxLength={60}
                      onChange={(e) => onEditField(field.key, { label: e.target.value })}
                    />
                  </label>
                  {field.type !== 'select' && (
                    <label className="block">
                      <span className="mb-0.5 block text-[10px] font-medium uppercase tracking-wide text-pencil">
                        Placeholder
                      </span>
                      <input
                        type="text"
                        className="field-input !py-1 !text-xs"
                        value={field.placeholder ?? ''}
                        maxLength={160}
                        onChange={(e) => onEditField(field.key, { placeholder: e.target.value })}
                      />
                    </label>
                  )}
                </div>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-ink">
                  <input
                    type="checkbox"
                    checked={Boolean(field.required)}
                    onChange={(e) => onEditField(field.key, { required: e.target.checked })}
                  />
                  Required field
                </label>
              </div>
            )}

            {field.type === 'select' ? (
              <select
                id={id}
                className="field-input"
                value={values[field.key] ?? ''}
                onChange={(e) => set(field.key, e.target.value)}
              >
                <option value="">Choose…</option>
                {field.options?.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            ) : (
              <input
                id={id}
                className="field-input"
                type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}
                value={values[field.key] ?? ''}
                placeholder={field.placeholder}
                maxLength={field.maxLength}
                onChange={(e) => set(field.key, e.target.value)}
              />
            )}
          </div>
        )
      })}

      {deletedFields && deletedFields.length > 0 && onRestoreField && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-rule/60 pt-2 text-[11px] text-pencil">
          <span>Removed:</span>
          {deletedFields.map((field) => (
            <button
              key={field.key}
              type="button"
              onClick={() => onRestoreField(field.key)}
              className="rounded border border-rule bg-sheet px-1.5 py-0.5 text-[11px] text-ink transition-colors hover:border-ink"
            >
              + Restore {field.label}
            </button>
          ))}
        </div>
      )}
    </form>
  )
}

/** True when every required field has a non-empty value. */
export function isComplete(fields: readonly FieldDef[], values: TemplateValues): boolean {
  return fields.every((f) => !f.required || (values[f.key]?.trim() ?? '') !== '')
}
