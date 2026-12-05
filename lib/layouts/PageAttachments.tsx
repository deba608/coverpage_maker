import type { LayoutProps } from '@/lib/templates/types'

/**
 * User-inserted photos. Rendered by every shared layout, above the template
 * content, with exact millimetre positioning - so preview, print, and PDF
 * agree. The editor-only handles are plain DOM like the logo resize handle;
 * nothing here uses hooks, keeping the server-render purity contract.
 */
export function PageAttachments({
  brand,
  interactive,
  positionHandles = interactive,
}: Pick<LayoutProps, 'brand' | 'interactive' | 'positionHandles'>) {
  if (!brand.attachments?.length) return null

  return (
    <>
      {brand.attachments.map((attachment, index) => (
        <div
          key={attachment.id}
          data-attachment={interactive ? index : undefined}
          style={{
            position: 'absolute',
            left: `${attachment.xMm}mm`,
            top: `${attachment.yMm}mm`,
            width: `${attachment.widthMm}mm`,
            height: `${attachment.heightMm}mm`,
            zIndex: 6,
            cursor: positionHandles ? 'move' : undefined,
          }}
          {...(positionHandles
            ? {
                'data-nudge': 'attachment-move',
                'data-attachment-index': index,
                tabIndex: 0,
                role: 'group',
                'aria-label': `Move photo ${index + 1}. Use the arrow keys; hold Shift for larger steps.`,
              }
            : {})}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- PDF path has no next/image runtime */}
          <img
            src={attachment.src}
            alt=""
            draggable={false}
            style={{ width: '100%', height: '100%', display: 'block' }}
          />
          {positionHandles && (
            <>
              <span
                data-attachment-resize={index}
                data-attachment-index={index}
                tabIndex={0}
                role="slider"
                aria-label={`Photo ${index + 1} width`}
                aria-valuemin={10}
                aria-valuemax={200}
                aria-valuenow={attachment.widthMm}
                aria-valuetext={`${attachment.widthMm} millimetres`}
                title="Drag to resize, or focus and use the arrow keys"
                style={{
                  position: 'absolute',
                  right: '-6px',
                  bottom: '-6px',
                  width: '12px',
                  height: '12px',
                  background: '#fff',
                  border: '2px solid #2563eb',
                  borderRadius: '2px',
                  cursor: 'nwse-resize',
                }}
              />
              <button
                type="button"
                data-attachment-delete={index}
                aria-label={`Remove photo ${index + 1}`}
                title="Remove photo"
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
