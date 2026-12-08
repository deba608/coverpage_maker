import { beforeEach, describe, expect, it } from 'vitest'
import { createDocument, listDocuments, readDocument, saveDocument } from './storage'

beforeEach(() => localStorage.clear())

describe('document storage', () => {
  it('round-trips rich JSON and preserves another document', () => {
    const first = createDocument()
    const second = createDocument('Other')
    const content = { type: 'doc', content: [{ type: 'paragraph', content: [
      { type: 'text', marks: [{ type: 'bold' }], text: 'Hello' },
    ] }] }
    const saved = saveDocument({ ...first, content })
    expect(readDocument(first.id)).toEqual(saved)
    expect(readDocument(first.id)?.content).toEqual(content)
    expect(listDocuments()).toContainEqual(second)
  })

  it('rejects a stale revision', () => {
    const doc = createDocument()
    saveDocument({ ...doc, title: 'New title' })
    expect(saveDocument(doc)).toBeNull()
    expect(readDocument(doc.id)?.title).toBe('New title')
  })
})
