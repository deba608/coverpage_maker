'use client'

import { fileToImageDataUri } from '@/lib/customize'
import { useRef, useState } from 'react'
import { useEditorState, type Editor } from '@tiptap/react'

export function DocumentToolbar({ editor }: { editor: Editor }) {
  const [imageError, setImageError] = useState('')
  const state = useEditorState({
    editor,
    selector: ({ editor }) => ({
      active: ['bold', 'italic', 'underline', 'strike', 'highlight', 'bulletList', 'orderedList', 'blockquote', 'table']
        .filter(name => editor.isActive(name)),
      level: Number(editor.getAttributes('heading').level || 0),
      align: editor.getAttributes('heading').textAlign || editor.getAttributes('paragraph').textAlign || 'left',
      undo: editor.can().undo(),
      redo: editor.can().redo(),
    }),
  })

  const fileInput = useRef<HTMLInputElement>(null)
  async function insertImage(file?: File) {
    if (!file) return
    try {
      const { src } = await fileToImageDataUri(file)
      if (!editor.isDestroyed) editor.chain().focus().setImage({ src }).run()
      setImageError('')
    } catch {
      setImageError('Could not insert this image. Try a smaller PNG, JPEG, or WebP.')
    }
  }

  const chain = () => editor.chain().focus()
  const buttons = [
    { name: 'bold', label: 'Bold', run: () => chain().toggleBold().run() },
    { name: 'italic', label: 'Italic', run: () => chain().toggleItalic().run() },
    { name: 'underline', label: 'Underline', run: () => chain().toggleUnderline().run() },
    { name: 'strike', label: 'Strikethrough', run: () => chain().toggleStrike().run() },
    { name: 'highlight', label: 'Highlight', run: () => chain().toggleHighlight().run() },
    { name: 'bulletList', label: 'Bullets', run: () => chain().toggleBulletList().run() },
    { name: 'orderedList', label: 'Numbering', run: () => chain().toggleOrderedList().run() },
    { name: 'blockquote', label: 'Quote', run: () => chain().toggleBlockquote().run() },
  ]

  return (
    <div className="document-tools flex flex-wrap items-center gap-1 rounded border border-rule bg-sheet p-2 text-sm" role="group" aria-label="Document formatting">
      <button disabled={!state.undo} onClick={() => chain().undo().run()}>Undo</button>
      <button disabled={!state.redo} onClick={() => chain().redo().run()}>Redo</button>
      <select aria-label="Paragraph style" value={state.level} onChange={event => {
        const level = Number(event.target.value) as 0 | 1 | 2 | 3
        if (level) chain().setHeading({ level }).run()
        else chain().setParagraph().run()
      }}>
        <option value={0}>Normal text</option>
        {[1, 2, 3].map(level => <option key={level} value={level}>Heading {level}</option>)}
      </select>
      {buttons.map(button => (
        <button key={button.name} aria-pressed={state.active.includes(button.name)} onClick={button.run}>
          {button.label}
        </button>
      ))}
      <select aria-label="Alignment" value={state.align} onChange={event => chain().setTextAlign(event.target.value).run()}>
        <option value="left">Align left</option>
        <option value="center">Center</option>
        <option value="right">Align right</option>
      </select>
      <button onClick={() => fileInput.current?.click()}>Insert image</button>
      <input hidden ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" aria-label="Insert image file"
        onChange={event => { void insertImage(event.target.files?.[0]); event.target.value = '' }} />
      <button onClick={() => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>Insert table</button>
      {state.active.includes('table') && <>
        <button onClick={() => chain().addRowAfter().run()}>Add row</button>
        <button onClick={() => chain().addColumnAfter().run()}>Add column</button>
        <button onClick={() => chain().deleteRow().run()}>Delete row</button>
        <button onClick={() => chain().deleteColumn().run()}>Delete column</button>
        <button onClick={() => chain().deleteTable().run()}>Delete table</button>
      </>}
      {imageError && <span role="alert">{imageError}</span>}
    </div>
  )
}
