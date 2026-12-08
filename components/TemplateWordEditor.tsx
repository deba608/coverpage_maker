'use client'

import { useEffect, useRef } from 'react'
import { useEditor, type JSONContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'

const extensions = [
  StarterKit.configure({ heading: { levels: [1, 2, 3] }, code: false, codeBlock: false, horizontalRule: false, link: false, trailingNode: false }),
]

export function TemplateWordEditor({ source, content, onChange }: {
  source: string
  content?: JSONContent
  onChange: (content: JSONContent, text: string) => void
}) {
  const host = useRef<HTMLSpanElement>(null)
  const editor = useEditor({
    extensions,
    immediatelyRender: false,
    content: content ?? { type: 'doc', content: [{ type: 'paragraph', content: source ? [{ type: 'text', text: source }] : [] }] },
    editorProps: { attributes: { class: 'word-region-input', 'aria-label': 'Edit template content', role: 'textbox', 'aria-multiline': 'true' } },
    onUpdate: ({ editor }) => onChange(editor.getJSON(), editor.getText()),
  })
  useEffect(() => {
    if (!editor || !host.current) return
    const dom = editor.view.dom
    host.current.appendChild(dom)
    editor.commands.focus('end')
    return () => { dom.remove() }
  }, [editor])
  return <span ref={host} onClick={event => event.stopPropagation()} />
}
