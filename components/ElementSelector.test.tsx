import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { ElementSelector } from './ElementSelector'
import type { BrandConfig, TemplateMeta } from '@/lib/templates/types'

const brand: BrandConfig = {
  institution: ['Example College'],
  font: 'times',
  border: 'none',
}

const meta: TemplateMeta = {
  id: 'example',
  name: 'Example',
  description: '',
  thumbnail: '',
  layout: 'classic-seal',
  brand,
  fields: [{ key: 'name', label: 'Name', type: 'text', slot: 'details', required: true }],
}

function renderSelector(onChange = vi.fn()) {
  render(
    <ElementSelector editorMode="position" onModeChange={vi.fn()} templateId="example" brand={brand} overrides={{}} onChange={onChange} scale={1}>
      <div>
        <span
          data-nudge="logo-move"
          tabIndex={0}
          role="group"
          aria-label="Move logo"
        />
        <span
          data-nudge="content-top"
          tabIndex={0}
          role="group"
          aria-label="Move heading"
        />
        <span
          data-drag-handle="logo"
          tabIndex={0}
          role="slider"
          aria-label="Logo width"
          aria-valuenow={55}
          aria-valuemin={20}
          aria-valuemax={120}
        />
      </div>
    </ElementSelector>,
  )
  return onChange
}

describe('Combined edit settings', () => {
  it('shows one font size control and one ruler toggle', () => {
    renderSelector()
    expect(screen.getAllByLabelText('Selected text size')).toHaveLength(1)
    expect(screen.getAllByLabelText('Rulers')).toHaveLength(1)
    expect(screen.queryByLabelText('Content top margin mm')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Align to page')).toBeDisabled()
  })
})

it('aligns a selected text element to the page edge', () => {
  const onChange = vi.fn()
  const { container } = render(<ElementSelector editorMode="position" onModeChange={vi.fn()} templateId="example" brand={brand} overrides={{}} onChange={onChange} scale={1}>
    <div data-interactive><span data-element="title">Title</span></div>
  </ElementSelector>)
  const root = container.querySelector<HTMLElement>('[data-editor-mode]')!
  const paper = container.querySelector<HTMLElement>('[data-interactive]')!
  const element = container.querySelector<HTMLElement>('[data-element="title"]')!
  root.setPointerCapture = vi.fn()
  vi.spyOn(paper, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 210, 297))
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(50, 30, 40, 10))
  fireEvent.pointerDown(element, { button: 0, clientX: 50, clientY: 30 })
  fireEvent.pointerUp(root, { clientX: 50, clientY: 30 })
  fireEvent.click(screen.getByLabelText('Align to page'))
  fireEvent.click(screen.getByLabelText('Align to page right'))
  expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ elementsByTemplate: { example: { title: { xMm: 120, yMm: 0 } } } }))
})

describe('ElementSelector keyboard editing', () => {
  it('grows the logo with the right arrow key', () => {
    const onChange = renderSelector()
    fireEvent.keyDown(screen.getByLabelText('Logo width'), { key: 'ArrowRight' })
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ logoWidthMm: 55.5 }),
    )
  })

  it('shrinks the logo with the left arrow key and clamps at the minimum', () => {
    const onChange = renderSelector()
    fireEvent.keyDown(screen.getByLabelText('Logo width'), { key: 'ArrowLeft' })
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ logoWidthMm: 54.5 }),
    )
  })

  it('uses larger steps while Shift is held', () => {
    const onChange = renderSelector()
    fireEvent.keyDown(screen.getByLabelText('Logo width'), {
      key: 'ArrowRight',
      shiftKey: true,
    })
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ logoWidthMm: 60 }),
    )
  })

  it('moves the logo with the arrow keys', () => {
    const onChange = renderSelector()
    const handle = screen.getByLabelText('Move logo')
    fireEvent.keyDown(handle, { key: 'ArrowRight' })
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ logoOffsetXMm: 0.5 }),
    )
    fireEvent.keyDown(handle, { key: 'ArrowUp' })
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ logoOffsetYMm: -0.5 }),
    )
  })

  it('moves the heading block vertically, not horizontally', () => {
    const onChange = renderSelector()
    const handle = screen.getByLabelText('Move heading')
    fireEvent.keyDown(handle, { key: 'ArrowDown' })
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ contentTopMm: 28.5 }),
    )

    onChange.mockClear()
    fireEvent.keyDown(handle, { key: 'ArrowLeft' })
    expect(onChange).not.toHaveBeenCalled()
  })

  it('ignores arrow keys inside a nested editor', () => {
    const onChange = vi.fn()
    render(
      <ElementSelector editorMode="position" onModeChange={vi.fn()} templateId="example" brand={brand} overrides={{}} onChange={onChange} scale={1}>
        <div data-nudge="logo-move" tabIndex={0} role="group" aria-label="Move logo">
          <input aria-label="Nested field" />
        </div>
      </ElementSelector>,
    )
    fireEvent.keyDown(screen.getByLabelText('Nested field'), { key: 'ArrowRight' })
    expect(onChange).not.toHaveBeenCalled()
  })
})


describe('preview modes', () => {
  it('separates text editing, movement, and page settings on the same target', () => {
    const onRequestEdit = vi.fn()
    const onChange = vi.fn()
    const selector = (editorMode: 'text' | 'position' | 'page') => (
      <ElementSelector {...{ editorMode, onChange, onRequestEdit, brand }} templateId="example"
        onModeChange={vi.fn()} overrides={{}} scale={1}>
        <div data-zone="heading" data-nudge="content-top" data-field-key="name">College</div>
      </ElementSelector>
    )
    const { rerender } = render(selector('text'))
    const heading = screen.getByText('College')
    fireEvent.click(heading)
    expect(onRequestEdit).toHaveBeenCalledOnce()
    expect(screen.queryByLabelText(/Top/)).toBeNull()
    fireEvent.keyDown(heading, { key: 'ArrowDown' })
    expect(onChange).not.toHaveBeenCalled()

    rerender(selector('position'))
    fireEvent.click(heading)
    expect(screen.getByLabelText(/Top/)).toBeInTheDocument()
    expect(screen.queryByPlaceholderText('Address')).toBeNull()
    expect(onRequestEdit).toHaveBeenCalledTimes(1)

    rerender(selector('page'))
    fireEvent.click(heading)
    expect(screen.getByLabelText('Border')).toBeInTheDocument()
    expect(onRequestEdit).toHaveBeenCalledTimes(1)
  })
})

describe('toolbar content tools', () => {
  it('adds a custom field from the toolbar', () => {
    const onChange = vi.fn()
    render(
      <ElementSelector editorMode="position" onModeChange={vi.fn()} templateId="example"
        brand={brand} meta={meta} overrides={{}} onChange={onChange} scale={1}>
        <div data-interactive="" data-testid="paper"><span data-field-key="name">Name</span></div>
      </ElementSelector>,
    )

    fireEvent.click(screen.getByLabelText('Add a field'))
    const paper = screen.getByTestId('paper')
    vi.spyOn(paper, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 210, 297))
    fireEvent.click(paper, { clientX: 25, clientY: 40 })
    fireEvent.change(screen.getByPlaceholderText('e.g. Subject code'), {
      target: { value: 'Subject code' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add field' }))

    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        fieldsByTemplate: {
          example: [
            expect.objectContaining({
              key: 'subject-code',
              label: 'Subject code',
              type: 'text',
              slot: 'details',
            }),
          ],
        },
      }),
    )
  })

  it('deletes a template field by hiding it', () => {
    const onChange = vi.fn()
    render(
      <ElementSelector editorMode="position" onModeChange={vi.fn()} templateId="example"
        brand={brand} meta={meta} overrides={{}} onChange={onChange} scale={1}>
        <div data-interactive="" data-testid="paper"><span data-field-key="name">Name</span></div>
      </ElementSelector>,
    )

    fireEvent.click(screen.getByLabelText('Delete a field'))
    fireEvent.click(screen.getByText('Name'))

    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ hiddenFieldsByTemplate: { example: ['name'] } }),
    )
  })

  it('restores a hidden field', () => {
    const onChange = vi.fn()
    render(
      <ElementSelector editorMode="position" onModeChange={vi.fn()} templateId="example"
        brand={brand} meta={meta}
        overrides={{ hiddenFieldsByTemplate: { example: ['name'] } }}
        onChange={onChange} scale={1}>
        <div />
      </ElementSelector>,
    )

    fireEvent.click(screen.getByLabelText('Delete a field'))
    fireEvent.click(screen.getByRole('button', { name: 'Restore Name' }))

    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ hiddenFieldsByTemplate: {} }),
    )
  })

  it('moves an inserted photo with the keyboard', () => {
    const onChange = vi.fn()
    const photo = { id: 'photo-1', src: '/photo.png', xMm: 20, yMm: 30, widthMm: 40, heightMm: 20 }
    render(
      <ElementSelector editorMode="position" onModeChange={vi.fn()} templateId="example"
        brand={brand} meta={meta}
        overrides={{ attachmentsByTemplate: { example: [photo] } }}
        onChange={onChange} scale={1}>
        <div data-nudge="attachment-move" data-attachment-index={0} tabIndex={0}
          role="group" aria-label="Move photo 1" />
      </ElementSelector>,
    )

    fireEvent.keyDown(screen.getByLabelText('Move photo 1'), { key: 'ArrowRight' })

    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        attachmentsByTemplate: { example: [{ ...photo, xMm: 20.5 }] },
      }),
    )
  })

  it('deletes an inserted photo from the preview', () => {
    const onChange = vi.fn()
    const photo = { id: 'photo-1', src: '/photo.png', xMm: 20, yMm: 30, widthMm: 40, heightMm: 20 }
    render(
      <ElementSelector editorMode="position" onModeChange={vi.fn()} templateId="example"
        brand={brand} meta={meta}
        overrides={{ attachmentsByTemplate: { example: [photo] } }}
        onChange={onChange} scale={1}>
        <button type="button" data-attachment-delete={0} aria-label="Remove photo 1">×</button>
      </ElementSelector>,
    )

    fireEvent.click(screen.getByLabelText('Remove photo 1'))

    expect(onChange).toHaveBeenLastCalledWith({})
  })

  it('resizes an inserted photo while preserving its aspect ratio', () => {
    const onChange = vi.fn()
    const photo = { id: 'photo-1', src: '/photo.png', xMm: 20, yMm: 30, widthMm: 40, heightMm: 20 }
    render(
      <ElementSelector editorMode="position" onModeChange={vi.fn()} templateId="example"
        brand={brand} meta={meta}
        overrides={{ attachmentsByTemplate: { example: [photo] } }}
        onChange={onChange} scale={1}>
        <div data-nudge="attachment-move" data-attachment-index={0} tabIndex={0}
          role="group" aria-label="Move photo 1">
          <span data-attachment-resize={0} data-attachment-index={0} tabIndex={0}
            role="slider" aria-label="Photo 1 width" aria-valuenow={40}
            aria-valuemin={10} aria-valuemax={200} />
        </div>
      </ElementSelector>,
    )

    fireEvent.keyDown(screen.getByLabelText('Photo 1 width'), { key: 'ArrowRight' })

    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        attachmentsByTemplate: {
          example: [{ ...photo, widthMm: 40.5, heightMm: 20.3 }],
        },
      }),
    )
  })
})
