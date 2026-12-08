'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import TextAlign from '@tiptap/extension-text-align'
import { TableKit } from '@tiptap/extension-table'
import Highlight from '@tiptap/extension-highlight'
import Image from '@tiptap/extension-image'
import { createDocument, readDocument, type SavedDocument } from '@/lib/documents/storage'
import { useDocumentSave } from '@/lib/documents/useDocumentSave'
import { DocumentToolbar } from './DocumentToolbar'

const extensions = [
  StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
  TextAlign.configure({ types: ['paragraph', 'heading'], alignments: ['left', 'center', 'right'] }),
  TableKit, Highlight, Image,
]

function EditorSession({ initial }: { initial: SavedDocument }) {
  const router = useRouter()
  const [title, setTitle] = useState(initial.title)
  const [error, setError] = useState('')
  const { update, save, status } = useDocumentSave(initial)
  const editor = useEditor({
    extensions,
    content: initial.content,
    immediatelyRender: false,
    enableContentCheck: true,
    onContentError: ({ editor }) => {
      editor.setEditable(false)
      setError('This document contains unsupported content and could not be opened for editing.')
    },
    editorProps: { attributes: { class: 'document-body', 'aria-label': 'Document body', role: 'textbox', 'aria-multiline': 'true' } },
    onUpdate: ({ editor }) => update({ content: editor.getJSON() }),
  })

  function saveCopy() {
    if (!editor) return
    try {
      const copy = createDocument((title || 'Untitled document') + ' (copy)', editor.getJSON())
      router.push('/docs/' + copy.id)
    } catch {
      setError('Could not save a copy. Check available browser storage.')
    }
  }

  return (
    <section className="mx-auto max-w-5xl px-4 py-5">
      <Link className="text-sm text-ink underline" href="/docs">All documents</Link>
      <header className="my-3 flex flex-wrap items-center gap-3">
        <input className="field-input min-w-0 flex-1 text-xl" aria-label="Document title" value={title}
          onChange={event => { setTitle(event.target.value); update({ title: event.target.value }) }} />
        <span role="status" className="text-sm">{status}</span>
        <button className="btn-ink" onClick={save}>Save</button>
        {status.startsWith('Another tab') && <button className="btn-ghost" onClick={saveCopy}>Save a copy</button>}
      </header>
      {error && <p role="alert">{error}</p>}
      {editor && <DocumentToolbar editor={editor} />}
      <div className="mx-auto mt-4 max-w-[210mm] overflow-x-auto border border-rule bg-sheet shadow-sm">
        <EditorContent editor={editor} />
      </div>
    </section>
  )
}

export function DocumentEditor({ id }: { id: string }) {
  const [doc, setDoc] = useState<SavedDocument | null>(null)
  const [message, setMessage] = useState('Opening document…')

  useEffect(() => {
    function load() {
      try {
        const record = readDocument(id)
        setDoc(record)
        if (!record) setMessage('This document was not found in this browser.')
      } catch {
        setMessage('Could not read this document from browser storage.')
      }
    }
    load()
  }, [id])

  if (doc) return <EditorSession initial={doc} />
  return <section className="mx-auto max-w-4xl p-6"><p>{message}</p><Link href="/docs" className="underline">All documents</Link></section>
}
