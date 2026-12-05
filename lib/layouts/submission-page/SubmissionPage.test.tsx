import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { templateMetaSchema } from '@/lib/templates/schema'
import bedMed from '@/lib/templates/bed-med/template.json'
import { SubmissionPage } from './SubmissionPage'

const meta = templateMetaSchema.parse(bedMed)

describe('SubmissionPage', () => {
  it('keeps blank values blank in print and shows hints only in preview', () => {
    const pdf = renderToStaticMarkup(
      <SubmissionPage brand={meta.brand} fields={meta.fields} values={{}} />,
    )
    expect(pdf).not.toContain('[Assignment Type]')
    expect(pdf).not.toContain('[Student Name]')

    const preview = renderToStaticMarkup(
      <SubmissionPage brand={meta.brand} fields={meta.fields} values={{}} interactive />,
    )
    expect(preview).toContain('[Assignment Type]')
    expect(preview).toContain('[Student Name]')
  })

  it('renders an added column field', () => {
    const html = renderToStaticMarkup(
      <SubmissionPage
        brand={meta.brand}
        fields={[
          ...meta.fields,
          { key: 'programme-code', label: 'Programme code', type: 'text', slot: 'right' },
        ]}
        values={{ 'programme-code': 'EDU-302' }}
      />,
    )
    expect(html).toContain('EDU-302')
  })
})
