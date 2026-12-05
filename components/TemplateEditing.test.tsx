import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { applyOverrides, type BrandOverrides } from '@/lib/customize'
import { getTemplate, listTemplates } from '@/lib/templates/registry'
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
  fireEvent.click(screen.getByText('Box select'))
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
