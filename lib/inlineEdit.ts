/**
 * DOM helpers for the preview's inline text editing. Kept hook-free so
 * layouts (pure functions that must survive renderToStaticMarkup) can call
 * them from ref/handler props.
 */

import { createElement, type CSSProperties, type ReactNode } from 'react'
import type { BrandConfig, TextFormat } from './templates/types'

export function textFormatStyle(format: TextFormat): CSSProperties {
  const family = format.typeface
  const fallback = family === 'Courier New' ? 'monospace'
    : family === 'Arial' || family === 'Verdana' ? 'sans-serif' : "'Tinos', serif"
  return {
    ...(family && { fontFamily: `'${family}', ${fallback}` }),
    ...(format.sizePt !== undefined && { fontSize: `${format.sizePt}pt` }),
    color: format.color,
    ...(format.bold !== undefined && { fontWeight: format.bold ? 700 : 400 }),
    ...(format.italic !== undefined && { fontStyle: format.italic ? 'italic' : 'normal' }),
    ...(format.underline !== undefined && { textDecoration: format.underline ? 'underline' : 'none' }),
    ...(format.align && { textAlign: format.align }),
    ...(format.textTransform && { textTransform: format.textTransform }),
    ...(format.letterSpacingEm !== undefined && { letterSpacing: `${format.letterSpacingEm}em` }),
    ...(format.lineHeight !== undefined && { lineHeight: format.lineHeight }),
  }
}

export function highlightText(content: ReactNode, color?: string) {
  return color && color !== 'transparent'
    ? createElement('span', { 'data-highlight': '', style: { backgroundColor: color } }, content)
    : content
}

/** Relative offsets preserve each flow layout's original alignment and spacing. */
export function textElementProps(brand: BrandConfig, key: string, interactive?: boolean) {
  const element = brand.textElements?.[key]
  return {
    'data-element': interactive ? key : undefined,
    style: element ? {
      position: 'relative' as const,
      left: element.xMm === undefined ? undefined : `${element.xMm}mm`,
      top: element.yMm === undefined ? undefined : `${element.yMm}mm`,
      ...textFormatStyle(element),
      display: element.align ? 'block' : undefined,
    } : undefined,
  }
}

/** Focuses a contentEditable node and selects its contents, Word-style. */
export function focusAndSelect(el: HTMLElement | null): void {
  if (!el || document.activeElement === el) return
  el.dataset.originalText = el.textContent ?? ''
  el.focus()
  try {
    const sel = window.getSelection()
    if (!sel) return
    const range = document.createRange()
    range.selectNodeContents(el)
    sel.removeAllRanges()
    sel.addRange(range)
  } catch {
    // selection is a nicety; caret placement already worked via focus()
  }
}
