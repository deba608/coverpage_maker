import { describe, expect, it } from 'vitest'
import { getTemplate } from './templates/registry'
import { buildShareUrl } from './share'

/**
 * Share links carry the whole template in the URL fragment. Chat apps truncate
 * long links, so the builder must drop inline images - the seal and any photo -
 * and say when even the stripped template is too large to send.
 */
const meta = getTemplate('sambalpur-lab')!.meta
const bigLogo = `data:image/png;base64,${'A'.repeat(40_000)}`

describe('buildShareUrl', () => {
  it('keeps a normal template intact', () => {
    const result = buildShareUrl(meta)
    expect(result.imagesStripped).toBe(false)
    expect(result.tooLong).toBe(false)
    expect(result.url).toMatch(/#t=[A-Za-z0-9_-]+$/)
  })

  it('strips inline images instead of emitting a mile-long link', () => {
    const withPhoto = {
      ...meta,
      brand: {
        ...meta.brand,
        logo: bigLogo,
        attachments: [{ id: 'a1', src: bigLogo, xMm: 5, yMm: 5, widthMm: 20, heightMm: 20 }],
      },
    }
    const result = buildShareUrl(withPhoto)
    expect(result.imagesStripped).toBe(true)
    expect(result.tooLong).toBe(false)
    expect(result.url.length).toBeLessThan(32_000)
    expect(result.url).not.toContain('data:image')
  })

  it('flags a template that is still too big after stripping', () => {
    const huge = {
      ...meta,
      fields: Array.from({ length: 200 }, (_, i) => ({
        key: `f${i}`,
        label: 'x'.repeat(500),
        type: 'text' as const,
        slot: 'details' as const,
      })),
    }
    expect(buildShareUrl(huge).tooLong).toBe(true)
  })
})
