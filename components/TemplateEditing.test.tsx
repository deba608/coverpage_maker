import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { applyOverrides, type BrandOverrides } from '@/lib/customize'
import { getTemplate, listTemplates } from '@/lib/templates/registry'
import { getLayout } from '@/lib/layouts/registry'
import { templateMetaSchema } from '@/lib/templates/schema'
import { ElementSelector, type EditorMode } from './ElementSelector'

it.each(listTemplates())('$id exposes every printed text node in all three modes', meta => {
  const { Component } = getTemplate(meta.id)!
  const onChange = vi.fn()
  const onRequestEdit = vi.fn()
  const onRequestBrandEdit = vi.fn()
  const editor = (editorMode: EditorMode) => <ElementSelector {...{ editorMode, onChange, onRequestEdit, onRequestBrandEdit }}
    onModeChange={vi.fn()} brand={meta.brand} overrides={{}} templateId={meta.id} scale={1}>
    <Component brand={meta.brand} fields={meta.fields} values={{}} interactive />
  </ElementSelector>
  const view = render(editor('text'))
  const page = view.container.querySelector('[data-interactive]')!
  const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT)
  const targets = new Set<HTMLElement>()
  function expectTextEditor(target: HTMLElement) {
    if (target.dataset.fieldKey) expect(onRequestEdit).toHaveBeenLastCalledWith(target.dataset.fieldKey)
    else if (target.dataset.brandKey) expect(onRequestBrandEdit).toHaveBeenLastCalledWith(target.dataset.brandKey)
    else {
      expect(screen.getByLabelText('Line text')).toBeInTheDocument()
      fireEvent.click(screen.getByLabelText('Close'))
    }
    onRequestEdit.mockClear()
    onRequestBrandEdit.mockClear()
  }
  while (walker.nextNode()) {
    if (!walker.currentNode.textContent?.trim()) continue
    const target = walker.currentNode.parentElement!
    expect(target.closest('[data-element], [data-line-index]')).toBeTruthy()
    targets.add(target)
    fireEvent.click(target)
    expectTextEditor(target)
  }
  view.rerender(editor('position'))
  for (const target of targets) {
    fireEvent.click(target)
    const inputs = screen.getAllByRole('spinbutton')
    expect(inputs.length).toBeGreaterThanOrEqual(3)
    fireEvent.change(inputs.at(-1)!, { target: { value: '31' } })
    const overrides = onChange.mock.lastCall![0]
    const adjusted = templateMetaSchema.parse(applyOverrides(meta, overrides))
    const element = target.closest<HTMLElement>('[data-element]')?.dataset.element
    const line = target.closest<HTMLElement>('[data-line-index]')?.dataset.lineIndex
    expect(element ? adjusted.brand.textElements![element].sizePt : adjusted.brand.coverLines![Number(line)].sizePt).toBe(31)
    fireEvent.click(screen.getByLabelText('Close'))
    fireEvent.doubleClick(target)
    expectTextEditor(target)
  }
  view.rerender(editor('page'))
  for (const target of targets) {
    fireEvent.click(target)
    expect(screen.getByLabelText('Border')).toBeInTheDocument()
    expect(screen.getByLabelText('Font')).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Close'))
    fireEvent.doubleClick(target)
    expectTextEditor(target)
  }
})

it('box-selects text and a logo, moves them together, and resizes only selected text', () => {
  const meta = listTemplates().find(t => t.layout === 'word-cover')!
  const { Component } = getTemplate(meta.id)!
  function Editor() {
    const [overrides, set] = useState<BrandOverrides>({})
    return <ElementSelector editorMode="position" onModeChange={vi.fn()} templateId={meta.id}
      brand={meta.brand} overrides={overrides} onChange={set} scale={1}>
      <Component brand={applyOverrides(meta, overrides).brand} fields={meta.fields} values={{}} interactive />
    </ElementSelector>
  }
  const { container } = render(<Editor />)
  const page = container.querySelector<HTMLElement>('[data-editor-mode]')!
  page.setPointerCapture = vi.fn()
  const first = page.querySelector<HTMLElement>('[data-line-index="0"]')!
  const second = page.querySelector<HTMLElement>('[data-line-index="1"]')!
  const logo = page.querySelector<HTMLElement>('[data-nudge="logo-move"]')!
  for (const el of [first, logo]) vi.spyOn(el, 'getBoundingClientRect').mockReturnValue(new DOMRect(20, 20, 10, 20))
  fireEvent.click(screen.getByLabelText('Box select'))
  fireEvent.pointerDown(page, { button: 0, clientX: 2, clientY: 2 })
  fireEvent.pointerUp(page, { clientX: 50, clientY: 50 })
  expect(screen.getByText('2 selected')).toBeInTheDocument()
  fireEvent.pointerDown(second, { shiftKey: true, button: 0, clientX: 60, clientY: 60 })
  fireEvent.pointerUp(page, { clientX: 60, clientY: 60 })
  expect(screen.getByText('3 selected')).toBeInTheDocument()
  fireEvent.pointerDown(first, { button: 0, clientX: 20, clientY: 20 })
  fireEvent.pointerMove(page, { clientX: 58, clientY: 58 })
  fireEvent.pointerUp(page)
  expect(parseFloat(first.style.left)).toBe((meta.brand.coverLines![0].xMm ?? 25.4) + 10)
  expect(parseFloat(logo.style.left)).toBe(meta.brand.coverImages![0].xMm + 10)
  const size = screen.getByLabelText('Selected text size')
  fireEvent.change(size, { target: { value: 28 } })
  fireEvent.blur(size)
  expect(first.style.fontSize).toBe('28pt')
  expect(second.style.fontSize).toBe('28pt')
  expect(logo.style.width).toBe(meta.brand.coverImages![0].widthMm + 'mm')
})

it.each(['classic-seal', 'submission-page', 'word-cover'])('formats a selected block in the %s preview and printable layout', layout => {
  const meta = listTemplates().find(item => item.layout === layout)
  // Imported templates can use layouts absent from the bundled gallery.
  const fixture = meta ?? { ...listTemplates()[0], layout: layout as 'classic-seal' | 'submission-page' }
  const Component = getLayout(fixture.layout)!.Component
  function Editor() {
    const [overrides, setOverrides] = useState<BrandOverrides>({})
    const updated = templateMetaSchema.parse(applyOverrides(fixture, overrides))
    const props = { brand: updated.brand, fields: updated.fields, values: {} }
    return <>
      <ElementSelector editorMode="text" onModeChange={vi.fn()} templateId={fixture.id}
        brand={fixture.brand} overrides={overrides} onChange={setOverrides} scale={1}>
        <Component {...props} interactive />
      </ElementSelector>
      <section aria-label="Printed page"><Component {...props} /></section>
    </>
  }
  const { container } = render(<Editor />)
  const selector = layout === 'word-cover' ? '[data-line-index="0"]' : '[data-element="institution.0"]'
  const block = container.querySelector<HTMLElement>(selector)!
  fireEvent.click(block)
  fireEvent.change(screen.getByLabelText('Font family'), { target: { value: 'Arial' } })
  fireEvent.click(screen.getByLabelText('Text color'))
  fireEvent.change(screen.getByLabelText('Custom text color'), { target: { value: '#316899' } })
  fireEvent.click(screen.getByRole('button', { name: 'Highlight' }))
  fireEvent.change(screen.getByLabelText('Highlight color'), { target: { value: '#ffee11' } })
  fireEvent.keyDown(screen.getByLabelText('Highlight color'), { key: 'Escape' })
  fireEvent.click(screen.getByRole('button', { name: 'underline' }))
  fireEvent.click(screen.getByRole('button', { name: 'Align right' }))
  fireEvent.click(screen.getByRole('button', { name: 'Rulers' }))
  expect(container.querySelector('[data-rulers]')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Rulers' }))
  expect(container.querySelector('[data-rulers]')).toBeNull()
  const printed = screen.getByLabelText('Printed page').querySelector<HTMLElement>('.wc-line, .cs-institution, .sp-institution')!
  for (const el of [block, printed]) {
    expect(el.style.fontFamily).toContain('Arial')
    expect(el.style.color).toBe('rgb(49, 104, 153)')
    expect(el.style.textAlign).toBe('right')
    expect(el.style.textDecoration).toBe('underline')
    expect((el.querySelector<HTMLElement>('[data-highlight]') ?? el).style.backgroundColor).toBe('rgb(255, 238, 17)')
  }
  fireEvent.click(screen.getByRole('button', { name: 'Highlight' }))
  fireEvent.click(screen.getByRole('button', { name: 'None' }))
  expect(block.querySelector('[data-highlight]')).toBeNull()
  expect(printed.querySelector('[data-highlight]')).toBeNull()
})

it('places a field at the clicked A4 point and deletes only a clicked field', () => {
  const meta = listTemplates().find(item => item.layout === 'word-cover')!
  const { Component } = getTemplate(meta.id)!
  function Editor() {
    const [overrides, setOverrides] = useState<BrandOverrides>({})
    const updated = templateMetaSchema.parse(applyOverrides(meta, overrides))
    return <ElementSelector meta={meta} editorMode="text" onModeChange={vi.fn()} templateId={meta.id}
      brand={meta.brand} overrides={overrides} onChange={setOverrides} scale={0.5}>
      <Component brand={updated.brand} fields={updated.fields} values={{}} interactive />
    </ElementSelector>
  }
  const { container } = render(<Editor />)
  const paper = container.querySelector<HTMLElement>('[data-interactive]')!
  vi.spyOn(paper, 'getBoundingClientRect').mockReturnValue(new DOMRect(20, 40, 420, 594))
  const original = paper.querySelector<HTMLElement>('[data-field-key]')!
  fireEvent.click(paper, { clientX: 120, clientY: 240 })
  expect(screen.getByRole('button', { name: 'Delete a field' })).toBeDisabled()
  fireEvent.click(screen.getByRole('button', { name: 'Add a field' }))
  fireEvent.change(screen.getByPlaceholderText('e.g. Subject code'), { target: { value: 'Lab date' } })
  fireEvent.click(screen.getByRole('button', { name: 'Add field' }))
  const added = screen.getByText('[Lab date]')
  expect(added.parentElement?.style.left).toBe('50mm')
  expect(added.parentElement?.style.top).toBe('100mm')
  fireEvent.click(added)
  fireEvent.click(screen.getByRole('button', { name: 'Delete a field' }))
  expect(added).not.toBeInTheDocument()
  expect(original).toBeInTheDocument()
})

it('adds, edits, and removes a text box at the clicked A4 point', () => {
  const meta = listTemplates()[0]
  const { Component } = getTemplate(meta.id)!
  function Editor() {
    const [overrides, setOverrides] = useState<BrandOverrides>({})
    const updated = templateMetaSchema.parse(applyOverrides(meta, overrides))
    return <ElementSelector meta={meta} editorMode="position" onModeChange={vi.fn()} templateId={meta.id}
      brand={meta.brand} overrides={overrides} onChange={setOverrides} scale={1}>
      <Component brand={updated.brand} fields={updated.fields} values={{}} interactive />
    </ElementSelector>
  }
  const { container } = render(<Editor />)
  const paper = container.querySelector<HTMLElement>('[data-interactive]')!
  vi.spyOn(paper, 'getBoundingClientRect').mockReturnValue(new DOMRect(20, 40, 420, 594))
  fireEvent.click(screen.getByRole('button', { name: 'Add a text box' }))
  fireEvent.click(paper, { clientX: 220, clientY: 337 })
  const box = container.querySelector<HTMLElement>('[data-textbox]')!
  expect(box).toBeInTheDocument()
  expect(box.textContent).toContain('Text')
  // Centre of the click, offset by half the default 50mm width and 5mm top.
  expect(box.style.left).toBe('75mm')
  expect(box.style.top).toBe('143.5mm')
  expect(box.style.fontSize).toBe('20pt')
  expect(box).toHaveAttribute('data-textbox-editing')
  fireEvent.change(screen.getByLabelText('Text box content'), { target: { value: 'Submitted to' } })
  expect(box.textContent).toContain('Submitted to')
  fireEvent.click(screen.getByRole('button', { name: 'Bold' }))
  expect(box.style.fontWeight).toBe('bold')
  fireEvent.click(screen.getByRole('button', { name: 'Done' }))
  expect(box).not.toHaveAttribute('data-textbox-editing')
  fireEvent.click(screen.getByRole('button', { name: 'Remove text box 1' }))
  expect(container.querySelector('[data-textbox]')).toBeNull()
})
