import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { FieldDef } from '@/lib/templates/types'
import { templateMetaSchema } from '@/lib/templates/schema'
import history from '@/lib/templates/history/template.json'
import { WordCover } from './WordCover'

const meta = templateMetaSchema.parse(history)

describe('WordCover', () => {
  it('keeps blank field tokens blank in print and shows hints only in preview', () => {
    const pdf = renderToStaticMarkup(
      <WordCover brand={meta.brand} fields={meta.fields} values={{}} />,
    )
    expect(pdf).not.toContain('[Topic]')
    expect(pdf).not.toContain('[Student Name]')

    const preview = renderToStaticMarkup(
      <WordCover brand={meta.brand} fields={meta.fields} values={{}} interactive />,
    )
    expect(preview).toContain('[Topic]')
    expect(preview).toContain('[Student Name]')
  })

  it('renders added fields from hyphenated tokens', () => {
    const fields: FieldDef[] = [
      ...meta.fields,
      { key: 'subject-code', label: 'Subject code', type: 'text', slot: 'details' },
    ]
    const brand = {
      ...meta.brand,
      coverLines: [
        ...meta.brand.coverLines!,
        { text: 'Subject code: {subject-code}', yMm: 270, sizePt: 12, align: 'center' as const },
      ],
    }
    const html = renderToStaticMarkup(
      <WordCover brand={brand} fields={fields} values={{ 'subject-code': 'HI-401' }} />,
    )
    expect(html).toContain('HI-401')
  })
})
