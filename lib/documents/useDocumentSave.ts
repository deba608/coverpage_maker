'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { saveDocument, type SavedDocument } from './storage'

export function useDocumentSave(initial: SavedDocument) {
  const draft = useRef(initial)
  const dirty = useRef(false)
  const [status, setStatus] = useState('Saved')

  const save = useCallback(() => {
    if (!dirty.current) return
    try {
      const next = saveDocument(draft.current)
      if (!next) {
        setStatus('Another tab changed this document. Save a copy to keep your edits.')
        return
      }
      draft.current = next
      dirty.current = false
      setStatus('Saved')
    } catch {
      setStatus('Save failed. Check browser storage and retry.')
    }
  }, [])

  useEffect(() => {
    const timer = window.setInterval(save, 30_000)
    function shortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        save()
      }
    }
    window.addEventListener('keydown', shortcut)
    window.addEventListener('pagehide', save)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('keydown', shortcut)
      window.removeEventListener('pagehide', save)
      save()
    }
  }, [save])

  function update(change: Partial<Pick<SavedDocument, 'title' | 'content'>>) {
    draft.current = { ...draft.current, ...change }
    dirty.current = true
    setStatus('Unsaved changes')
  }

  return { save, update, status }
}
