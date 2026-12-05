/**
 * DOM helpers for the preview's inline text editing. Kept hook-free so
 * layouts (pure functions that must survive renderToStaticMarkup) can call
 * them from ref/handler props.
 */

import type { BrandConfig } from './templates/types'

/** Relative offsets preserve each flow layout's original alignment and spacing. */
export function textElementProps(brand: BrandConfig, key: string, interactive?: boolean) {
  const element = brand.textElements?.[key]
  return {
    'data-element': interactive ? key : undefined,
    style: element ? {
      position: 'relative' as const,
      left: element.xMm === undefined ? undefined : `${element.xMm}mm`,
      top: element.yMm === undefined ? undefined : `${element.yMm}mm`,
      fontSize: element.sizePt === undefined ? undefined : `${element.sizePt}pt`,
    } : undefined,
  }
}

/** Focuses a contentEditable node and selects its contents, Word-style. */
export function focusAndSelect(el: HTMLElement | null): void {
  if (!el || document.activeElement === el) return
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
