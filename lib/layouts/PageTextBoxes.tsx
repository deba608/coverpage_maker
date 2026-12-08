import { highlightText, textFormatStyle } from '@/lib/inlineEdit'
import { wordRegion } from '@/lib/templates/wordContent'
import type { LayoutProps } from '@/lib/templates/types'

const FONT_STACKS: Record<string, string> = {
  times: "'Tinos', 'Times New Roman', Times, serif",
  serif: "Georgia, 'Times New Roman', serif",
  sans: 'Arial, Helvetica, sans-serif',
  garamond: "Garamond, 'EB Garamond', 'Tinos', serif",
}

/**
 * User-inserted free-form text boxes. Rendered by every shared layout with
 * exact millimetre positioning. The editor-only handles mirror PageAttachments.
 */
export function PageTextBoxes({
  brand,
  editWord,
  interactive,
  positionHandles = interactive,
}: Pick<LayoutProps, 'editWord' | 'brand' | 'interactive' | 'positionHandles'>) {
  if (!brand.textBoxes?.length) return null

  return (
    <>
      {brand.textBoxes.map((box, index) => (
        <div
          key={box.id}
          data-textbox={interactive ? index : undefined}
          style={{
            position: 'absolute',
            left: `${box.xMm}mm`,
            top: `${box.yMm}mm`,
            width: `${box.widthMm}mm`,
            minHeight: `${box.heightMm}mm`,
            zIndex: 7,
            cursor: positionHandles ? 'move' : undefined,
            padding: '1mm 1.5mm',
            fontFamily: box.typeface ? undefined : box.fontFamily ? FONT_STACKS[box.fontFamily] ?? box.fontFamily : 'inherit',
            ...textFormatStyle(box),
            fontSize: `${box.sizePt ?? 12}pt`,
            fontWeight: box.bold ? 'bold' : 'normal',
            fontStyle: box.italic ? 'italic' : 'normal',
            textAlign: box.align ?? 'left',
            color: box.color ?? '#000000',
            border: box.borderWidthPx
              ? `${box.borderWidthPx}px solid ${box.borderColor ?? '#000000'}`
              : 'none',
            backgroundColor: box.backgroundColor ?? 'transparent',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            lineHeight: box.lineHeight ?? 1.4,
            overflow: 'hidden',
            boxSizing: 'border-box',
          }}
          {...(positionHandles
            ? {
                'data-nudge': 'textbox-move',
                'data-textbox-index': index,
                tabIndex: 0,
                role: 'group',
                'aria-label': `Move text box ${index + 1}. Use the arrow keys; hold Shift for larger steps.`,
              }
            : {})}
        >
          {wordRegion(brand, 'box:' + box.id, box.text, highlightText(box.text || (interactive ? ' ' : ''), box.highlight), editWord)}
          {positionHandles && (
            <>
              <span
                data-textbox-resize={index}
                data-textbox-index={index}
                tabIndex={0}
                role="slider"
                aria-label={`Text box ${index + 1} size`}
                aria-valuemin={10}
                aria-valuemax={200}
                aria-valuenow={box.widthMm}
                aria-valuetext={`${box.widthMm} millimetres wide`}
                title="Drag to resize, or focus and use the arrow keys"
                style={{
                  position: 'absolute',
                  right: '-6px',
                  bottom: '-6px',
                  width: '12px',
                  height: '12px',
                  background: '#fff',
                  border: '2px solid #9333ea',
                  borderRadius: '2px',
                  cursor: 'nwse-resize',
                }}
              />
              <button
                type="button"
                data-textbox-delete={index}
                aria-label={`Remove text box ${index + 1}`}
                title="Remove text box"
                style={{
                  position: 'absolute',
                  top: '-9px',
                  right: '-9px',
                  width: '18px',
                  height: '18px',
                  display: 'grid',
                  placeItems: 'center',
                  border: 0,
                  borderRadius: '9999px',
                  background: '#b91c1c',
                  color: '#fff',
                  fontSize: '12px',
                  lineHeight: 1,
                  cursor: 'pointer',
                }}
              >
                ×
              </button>
            </>
          )}
        </div>
      ))}
    </>
  )
}
