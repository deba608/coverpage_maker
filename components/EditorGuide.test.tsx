import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { EditorGuide } from './EditorGuide'

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

function renderTour() {
  return render(<><section aria-label="Templates"><select aria-label="Template"><option>Example</option></select></section><section aria-label="Your details">Details</section><div data-editor-mode="position"><span data-element="title">Preview text</span></div><EditorGuide /></>)
}

it('shows a guided tour at the real controls, remembers dismissal, and reopens', () => {
  const view = renderTour()
  expect(screen.getByRole('dialog')).toHaveTextContent('Choose a template')
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  expect(screen.getByRole('dialog')).toHaveTextContent('Enter your details')
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  expect(screen.getByRole('dialog')).toHaveTextContent('Single-click to select and move')
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  expect(screen.getByRole('dialog')).toHaveTextContent('Double-click to edit text')
  fireEvent.click(screen.getByRole('button', { name: 'Skip tour' }))
  expect(localStorage.getItem('coverpage:guide-seen-v2')).toBe('1')
  view.unmount()
  renderTour()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'How to use' }))
  expect(screen.getByRole('dialog')).toHaveTextContent('Choose a template')
})
