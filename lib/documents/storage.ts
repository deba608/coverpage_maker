import type { JSONContent } from '@tiptap/react'
import { z } from 'zod'

const prefix = 'coverpage:document:'
const recordSchema = z.object({
  id: z.string(),
  title: z.string(),
  revision: z.number().int().positive(),
  updated: z.number(),
  content: z.object({ type: z.literal('doc'), content: z.array(z.object({ type: z.string() }).passthrough()) }),
})

export type SavedDocument = Omit<z.infer<typeof recordSchema>, 'content'> & { content: JSONContent }

export function readDocument(id: string): SavedDocument | null {
  const raw = localStorage.getItem(prefix + id)
  if (raw === null) return null
  const doc = recordSchema.parse(JSON.parse(raw))
  if (doc.id !== id) throw new Error('Invalid document ID')
  return doc
}

export function listDocuments() {
  const documents: SavedDocument[] = []
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(prefix)) {
      const doc = readDocument(key.slice(prefix.length))
      if (doc) documents.push(doc)
    }
  }
  return documents.sort((a, b) => b.updated - a.updated)
}

export function createDocument(title = 'Untitled document', content: JSONContent = {
  type: 'doc', content: [{ type: 'paragraph' }],
}): SavedDocument {
  const doc = { id: crypto.randomUUID(), title, content, revision: 1, updated: Date.now() }
  localStorage.setItem(prefix + doc.id, JSON.stringify(doc))
  return doc
}

export function saveDocument(doc: SavedDocument) {
  if (readDocument(doc.id)?.revision !== doc.revision) return null
  const next = { ...doc, revision: doc.revision + 1, updated: Date.now() }
  localStorage.setItem(prefix + doc.id, JSON.stringify(next))
  return next
}
