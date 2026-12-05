import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { TemplateMeta } from '@/lib/templates/types'
import { applyOverrides, type BrandOverrides } from '@/lib/customize'
import { templateMetaSchema } from '@/lib/templates/schema'
import sambalpurLab from '@/lib/templates/sambalpur-lab/template.json'
import bedMed from '@/lib/templates/bed-med/template.json'
import { FieldsPanel } from './FieldsPanel'

const baseMeta = templateMetaSchema.parse(sambalpurLab) as TemplateMeta

function Harness() {
  const [overrides, setOverrides] = useState<BrandOverrides>({})
  const meta = applyOverrides(baseMeta, overrides)
  return (
    <>
      <FieldsPanel meta={meta} overrides={overrides} onChange={setOverrides} />
      <ul aria-label="all fields">
        {meta.fields.map((field) => (
          <li key={field.key}>{field.label}</li>
        ))}
      </ul>
    </>
  )
}

describe('FieldsPanel', () => {
  it('adds an optional field and removes it again', () => {
    render(<Harness />)

    fireEvent.click(screen.getByRole('button', { name: /extra fields/i }))
    fireEvent.change(screen.getByLabelText('New field'), {
      target: { value: 'Subject code' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add field' }))

    expect(screen.getByLabelText('Label for Subject code')).toHaveValue('Subject code')
    expect(screen.getByLabelText('all fields')).toHaveTextContent('Subject code')

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    expect(screen.queryByLabelText('Label for Subject code')).not.toBeInTheDocument()
    expect(screen.getByLabelText('all fields')).not.toHaveTextContent('Subject code')
  })

  it('offers the right-hand column for a submission-page template', () => {
    const submission = templateMetaSchema.parse({
      ...baseMeta,
      id: 'demo-submission',
      layout: 'submission-page',
      fields: baseMeta.fields.filter((field) => ['name', 'rollNo'].includes(field.key)),
    }) as TemplateMeta
    render(<FieldsPanel meta={submission} overrides={{}} onChange={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: /extra fields/i }))
    fireEvent.change(screen.getByLabelText('New field'), {
      target: { value: 'Programme' },
    })
    expect(screen.getByLabelText('Show under')).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Right column' })).toBeInTheDocument()
  })
})
