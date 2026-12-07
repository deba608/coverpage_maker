import { describe, expect, it } from 'vitest'
import type { FieldDef, TextBox } from '@/lib/templates/types'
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

describe('text boxes', () => {
  const box: TextBox = {
    id: 'tb-test',
    text: 'Submitted to',
    xMm: 20,
    yMm: 30,
    widthMm: 50,
    heightMm: 12,
    sizePt: 12,
  }

  it('survives schema validation so the PDF path keeps them', () => {
    const adjusted = applyOverrides(meta, {
      textBoxesByTemplate: { [meta.id]: [box] },
    })
    expect(adjusted.brand.textBoxes).toEqual([box])
    // Regression: zod strips unknown keys, and brand.textBoxes was once
    // missing from the schema - the preview showed boxes but the PDF did not.
    expect(templateMetaSchema.parse(adjusted).brand.textBoxes).toEqual([box])
  })

  it('rejects text boxes with out-of-bounds geometry or styling', () => {
    const invalid = applyOverrides(meta, {
      textBoxesByTemplate: { [meta.id]: [{ ...box, widthMm: 999 }] },
    })
    expect(templateMetaSchema.safeParse(invalid).success).toBe(false)
    expect(
      templateMetaSchema.safeParse(
        applyOverrides(meta, {
          textBoxesByTemplate: { [meta.id]: [{ ...box, color: 'red; background:url(x)' }] },
        }),
      ).success,
    ).toBe(false)
  })
})
