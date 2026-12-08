'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { createDocument, listDocuments, type SavedDocument } from '@/lib/documents/storage'

export function DocumentList() {
  const router = useRouter()
  const [docs, setDocs] = useState<SavedDocument[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    function refresh() {
      try {
        setDocs(listDocuments())
        setError('')
      } catch {
        setError('Could not read documents from this browser.')
      }
    }
    refresh()
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [])

  function create() {
    try {
      router.push('/docs/' + createDocument().id)
    } catch {
      setError('Could not create a document. Check browser storage and try again.')
    }
  }

  return (
    <section className="mx-auto max-w-4xl px-4 py-8">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-ink">Documents</h1>
        <button className="rounded bg-ink px-4 py-2 text-sm text-sheet" onClick={create}>New document</button>
      </header>
      <p className="my-4 text-sm text-pencil">Saved in this browser on this device.</p>
      {error && <p role="alert">{error}</p>}
      {docs?.length === 0 && <p>Create your first document to start writing.</p>}
      <ul className="divide-y divide-rule">
        {docs?.map(doc => (
          <li key={doc.id}>
            <Link className="flex justify-between gap-4 py-3 text-ink" href={'/docs/' + doc.id}>
              <span className="truncate">{doc.title || 'Untitled document'}</span>
              <time className="shrink-0 text-sm text-pencil">{new Date(doc.updated).toLocaleDateString()}</time>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
