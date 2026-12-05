import { describe, expect, it } from 'vitest'
import type { FieldDef } from '@/lib/templates/types'
import { applyOverrides, customFieldKey } from './customize'
import { templateMetaSchema } from './templates/schema'
import sambalpurLab from './templates/sambalpur-lab/template.json'

const meta = templateMetaSchema.parse(sambalpurLab)

describe('extra fields', () => {
  const subjectCode: FieldDef = {
    key: 'subject-code',
    label: 'Subject code',
    type: 'text',
    slot: 'details',
  }

  it('appends custom fields to the template without mutating it', () => {
    const adjusted = applyOverrides(meta, {
      fieldsByTemplate: { [meta.id]: [subjectCode] },
    })
    expect(adjusted.fields).toHaveLength(meta.fields.length + 1)
    expect(adjusted.fields.at(-1)).toEqual(subjectCode)
    expect(meta.fields).not.toContainEqual(subjectCode)
  })

  it('leaves templates without custom fields untouched', () => {
    expect(applyOverrides(meta, {}).fields).toBe(meta.fields)
  })

  it('makes stable unique keys from labels', () => {
    expect(customFieldKey('Subject Code', [])).toBe('subject-code')
    expect(customFieldKey('  Subject Code! ', [])).toBe('subject-code')
    expect(customFieldKey('Subject Code', ['subject-code'])).toBe('subject-code-2')
    expect(customFieldKey('Subject Code', ['subject-code', 'subject-code-2'])).toBe(
      'subject-code-3',
    )
    expect(customFieldKey('!!!', [])).toBe('field')
  })
})
