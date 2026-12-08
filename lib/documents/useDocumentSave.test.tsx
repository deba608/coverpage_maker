import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createDocument, readDocument } from './storage'
import { useDocumentSave } from './useDocumentSave'

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

it('saves pending edits at 30 seconds', () => {
  const doc = createDocument()
  const { result } = renderHook(() => useDocumentSave(doc))
  act(() => result.current.update({ title: 'Revised' }))
  act(() => vi.advanceTimersByTime(29_999))
  expect(readDocument(doc.id)?.title).toBe(doc.title)
  act(() => vi.advanceTimersByTime(1))
  expect(readDocument(doc.id)?.title).toBe('Revised')
  expect(result.current.status).toBe('Saved')
})

it.each(['ctrlKey', 'metaKey'])('saves immediately with %s + S', modifier => {
  const doc = createDocument()
  const { result } = renderHook(() => useDocumentSave(doc))
  act(() => result.current.update({ title: 'Keyboard save' }))
  const event = new KeyboardEvent('keydown', { key: 's', [modifier]: true, cancelable: true })
  act(() => { window.dispatchEvent(event) })
  expect(event.defaultPrevented).toBe(true)
  expect(readDocument(doc.id)?.title).toBe('Keyboard save')
})

it('keeps a failed save dirty so the user can retry', () => {
  const doc = createDocument()
  const { result } = renderHook(() => useDocumentSave(doc))
  act(() => result.current.update({ title: 'Retry me' }))
  vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => { throw new Error('Quota') })
  act(() => result.current.save())
  expect(result.current.status).toContain('failed')
  act(() => result.current.save())
  expect(readDocument(doc.id)?.title).toBe('Retry me')
})
