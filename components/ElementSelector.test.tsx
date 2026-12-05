import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { ElementSelector } from './ElementSelector'
import type { BrandConfig } from '@/lib/templates/types'

const brand: BrandConfig = {
  institution: ['Example College'],
  font: 'times',
  border: 'none',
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
