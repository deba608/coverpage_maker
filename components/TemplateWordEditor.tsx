'use client'

import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useEditor, type JSONContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import TextAlign from '@tiptap/extension-text-align'
import { TableKit } from '@tiptap/extension-table'
import Highlight from '@tiptap/extension-highlight'
import Image from '@tiptap/extension-image'
import { DocumentToolbar } from './DocumentToolbar'

const extensions = [
  StarterKit.configure({ heading: { levels: [1, 2, 3] }, code: false, codeBlock: false, horizontalRule: false, link: false, trailingNode: false }),
  TextAlign.configure({ types: ['paragraph', 'heading'], alignments: ['left', 'center', 'right'] }),
  TableKit, Highlight, Image.extend({
    parseHTML() {
      return [{ tag: 'img[src]', getAttrs: element => /^data:image\/(png|jpeg|webp);base64,/i.test(element.getAttribute('src') ?? '') && null }]
    },
  }).configure({ allowBase64: true }),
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
  const toolbar = editor && document.getElementById('template-word-tools')
  return <>
    <span ref={host} onClick={event => event.stopPropagation()} />
    {editor && toolbar && createPortal(<div onClick={event => event.stopPropagation()}><DocumentToolbar editor={editor} /></div>, toolbar)}
  </>
}
