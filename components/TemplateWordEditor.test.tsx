import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import type { Editor } from '@tiptap/react'
import { listTemplates } from '@/lib/templates/registry'
import { App } from './App'

it('edits the selected coverpage in place and preserves rich formatting on return and in print', async () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  Object.defineProperties(Range.prototype, {
    getClientRects: { configurable: true, value: () => [] },
    getBoundingClientRect: { configurable: true, value: () => new DOMRect() },
  })
  localStorage.clear()
  const templates = listTemplates()
  const view = render(<App templates={templates} />)
  expect(screen.queryByRole('button', { name: 'Word mode' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Edit text' })).toHaveAttribute('aria-pressed', 'true')
  const original = view.container.querySelector<HTMLElement>('[data-element="institution.0"] .word-target')!
  fireEvent.click(original)
  const input = await screen.findByRole('textbox', { name: 'Edit template content' }) as HTMLElement & { editor: Editor }
  act(() => { input.editor.commands.selectAll(); input.editor.commands.insertContent('A revised heading'); input.editor.commands.selectAll() })
  await waitFor(() => expect(view.container.querySelector('.print-only')?.textContent).toContain('A revised heading'))
  fireEvent.change(screen.getByLabelText('Template'), { target: { value: templates[1].id } })
  expect(view.container.querySelector('.print-only')?.textContent).not.toContain('A revised heading')
  fireEvent.change(screen.getByLabelText('Template'), { target: { value: templates[0].id } })
  expect(view.container.querySelector('[data-element="institution.0"]')).toHaveTextContent('A revised heading')
  expect(JSON.parse(localStorage.getItem('coverpage:overrides-shared')!).wordByTemplate[templates[0].id]['institution.0'].content.type).toBe('doc')
  vi.unstubAllGlobals()
})
