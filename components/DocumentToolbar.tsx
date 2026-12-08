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
    { name: 'bold', label: 'Bold', icon: <b>B</b>, run: () => chain().toggleBold().run() },
    { name: 'italic', label: 'Italic', icon: <i>I</i>, run: () => chain().toggleItalic().run() },
    { name: 'underline', label: 'Underline', icon: <u>U</u>, run: () => chain().toggleUnderline().run() },
    { name: 'strike', label: 'Strikethrough', icon: <s>S</s>, run: () => chain().toggleStrike().run() },
    { name: 'highlight', label: 'Highlight', icon: <mark>ab</mark>, run: () => chain().toggleHighlight().run() },
    { name: 'bulletList', label: 'Bullets', icon: '• List', run: () => chain().toggleBulletList().run() },
    { name: 'orderedList', label: 'Numbering', icon: '1. List', run: () => chain().toggleOrderedList().run() },
    { name: 'blockquote', label: 'Quote', icon: 'Quote', run: () => chain().toggleBlockquote().run() },
  ]

  return (
    <div className="document-tools mb-1 flex flex-wrap items-center gap-0.5 rounded border border-rule bg-sheet p-1 text-xs" role="group" aria-label="Selected text formatting">
      <button title="Undo typing" aria-label="Undo typing" disabled={!state.undo} onClick={() => chain().undo().run()}>↶</button>
      <button title="Redo typing" aria-label="Redo typing" disabled={!state.redo} onClick={() => chain().redo().run()}>↷</button>
      <select aria-label="Paragraph style" value={state.level} onChange={event => {
        const level = Number(event.target.value) as 0 | 1 | 2 | 3
        if (level) chain().setHeading({ level }).run()
        else chain().setParagraph().run()
      }}>
        <option value={0}>Normal text</option>
        {[1, 2, 3].map(level => <option key={level} value={level}>Heading {level}</option>)}
      </select>
      {buttons.map(button => (
        <button key={button.name} title={button.label} aria-label={button.label} aria-pressed={state.active.includes(button.name)} onClick={button.run}>
          {button.icon}
        </button>
      ))}
      <select aria-label="Alignment" value={state.align} onChange={event => chain().setTextAlign(event.target.value).run()}>
        <option value="left">Align left</option>
        <option value="center">Center</option>
        <option value="right">Align right</option>
      </select>
      <select aria-label="Insert into text" value="" onChange={event => {
        if (event.target.value === 'image') fileInput.current?.click()
        if (event.target.value === 'table') chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
      }}>
        <option value="" disabled>Insert</option>
        <option value="image">Image</option>
        <option value="table">Table</option>
      </select>
      <input hidden ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" aria-label="Insert image file"
        onChange={event => { void insertImage(event.target.files?.[0]); event.target.value = '' }} />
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
