import { Fragment, type CSSProperties, type ReactNode } from 'react'
import type { JSONContent } from '@tiptap/react'
import { z } from 'zod'
import type { BrandConfig, LayoutProps } from './types'

const kinds = ['doc', 'paragraph', 'heading', 'text', 'hardBreak', 'blockquote', 'bulletList', 'orderedList', 'listItem', 'table', 'tableRow', 'tableHeader', 'tableCell', 'image'] as const
const marks = ['bold', 'italic', 'underline', 'strike', 'highlight'] as const

function validNode(value: unknown, depth = 0): boolean {
  if (depth > 30 || !value || typeof value !== 'object') return false
  const node = value as JSONContent
  if (!kinds.some(kind => kind === node.type)) return false
  if (node.type === 'text' && typeof node.text !== 'string') return false
  if (node.type === 'image' && !(typeof node.attrs?.src === 'string' && /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(node.attrs.src))) return false
  if (node.marks && !(Array.isArray(node.marks) && node.marks.every(mark => marks.some(type => type === mark?.type)))) return false
  return node.content === undefined || (Array.isArray(node.content) && node.content.every(child => validNode(child, depth + 1)))
}

export const wordEntriesSchema = z.record(z.string(), z.object({
  content: z.custom<JSONContent>(v => validNode(v) && (v as JSONContent).type === 'doc'),
  text: z.string(),
  source: z.string().optional(),
}))

export type WordEntries = z.infer<typeof wordEntriesSchema>

function paint(node: JSONContent, renderText: (text: string) => ReactNode): ReactNode {
  if (node.type === 'text') {
    let text = renderText(node.text ?? '')
    for (const mark of node.marks ?? []) {
      if (mark.type === 'bold') text = <strong>{text}</strong>
      if (mark.type === 'italic') text = <em>{text}</em>
      if (mark.type === 'underline') text = <u>{text}</u>
      if (mark.type === 'strike') text = <s>{text}</s>
      if (mark.type === 'highlight') text = <mark>{text}</mark>
    }
    return text
  }
  if (node.type === 'hardBreak') return <br />
  if (node.type === 'image') {
    // eslint-disable-next-line @next/next/no-img-element -- also used by the offline PDF renderer
    return <img src={node.attrs?.src} alt="" style={{ maxWidth: '100%', height: 'auto' }} />
  }
  const children = node.content?.map((child, i) => <Fragment key={i}>{paint(child, renderText)}</Fragment>)
  if (node.type === 'doc') {
    const only = node.content?.length === 1 && node.content[0]
    if (only && only.type === 'paragraph' && !only.attrs?.textAlign) {
      return only.content?.map((child, i) => <Fragment key={i}>{paint(child, renderText)}</Fragment>) ?? <br />
    }
    return children
  }
  // The template may put a region inside a heading or span. Inline elements
  // with explicit display roles keep valid markup in every layout and in PDF.
  const style: CSSProperties = { display: 'block' }
  const align = node.attrs?.textAlign
  if (['left', 'center', 'right'].includes(align)) style.textAlign = align
  if (node.type === 'heading') Object.assign(style, { fontWeight: 700, fontSize: [0, '2em', '1.5em', '1.25em'][Number(node.attrs?.level)] })
  if (node.type === 'blockquote') Object.assign(style, { borderLeft: '2px solid #aaa', paddingLeft: '1em' })
  if (node.type === 'bulletList' || node.type === 'orderedList') Object.assign(style, { paddingLeft: '1.5em', listStyleType: node.type === 'bulletList' ? 'disc' : 'decimal' })
  if (node.type === 'listItem') style.display = 'list-item'
  if (node.type === 'table') Object.assign(style, { display: 'table', width: '100%', borderCollapse: 'collapse' })
  if (node.type === 'tableRow') style.display = 'table-row'
  if (node.type === 'tableCell' || node.type === 'tableHeader') Object.assign(style, { display: 'table-cell', border: '1px solid', padding: '.25em' })
  return <span style={style}>{children || <br />}</span>
}

export function wordRegion(brand: BrandConfig, key: string, source: string, fallback: ReactNode,
  edit?: LayoutProps['editWord'], renderText: (text: string) => ReactNode = text => text) {
  const saved = brand.wordEntries?.[key]
  const matches = key.startsWith('field:') ? saved?.text.trim() === source.trim()
    : saved?.source === undefined || saved.source === source
  const entry = matches ? saved : undefined
  const content = entry ? paint(entry.content, renderText) : fallback
  return edit ? edit(key, source, content, entry?.content) : content
}
