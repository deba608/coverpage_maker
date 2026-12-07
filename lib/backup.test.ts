import { describe, expect, it } from 'vitest'
import { buildBackup, restoreBackup } from './backup'

/**
 * A backup file is user-editable JSON from disk, so the restore path is an
 * input boundary: it must reject non-backups with a readable message and must
 * not let a wrong type reach React state (a string `institution` crashes the
 * layout on `.map`, bad text-box geometry would 400 the whole PDF).
 */
describe('restoreBackup', () => {
  it('explains invalid JSON instead of leaking a SyntaxError', () => {
    expect(() => restoreBackup('{not json')).toThrow(/not valid JSON/)
  })

  it('rejects files that are not backups', () => {
    expect(() => restoreBackup('{"hello":true}')).toThrow(/Not a Coverpage Maker backup/)
  })

  it('keeps valid overrides and drops wrong-shaped ones', () => {
    const file = JSON.stringify({
      app: 'coverpage-maker',
      version: 1,
      customTemplates: [],
      overrides: {
        __shared__: {
          accentColor: '#ff0000',
          borderWidthMm: 2,
          institution: 'SAMBALPUR UNIVERSITY', // must be a string[]
          logoWidthMm: '40', // must be a number
          textBoxesByTemplate: {
            'sambalpur-lab': [
              { id: 'tb-ok', text: 'Submitted to', xMm: 20, yMm: 30, widthMm: 50, heightMm: 12 },
              { id: 'tb-bad', text: 'Off page', xMm: 999, yMm: 30, widthMm: 50, heightMm: 12 },
            ],
          },
        },
      },
      values: { name: 'Debashish', ignored: 42 },
    })

    const restored = restoreBackup(file)
    expect(restored.overrides.accentColor).toBe('#ff0000')
    expect(restored.overrides.borderWidthMm).toBe(2)
    expect(restored.overrides.institution).toBeUndefined()
    expect(restored.overrides.logoWidthMm).toBeUndefined()
    expect(restored.overrides.textBoxesByTemplate?.['sambalpur-lab']).toHaveLength(1)
    expect(restored.overrides.textBoxesByTemplate?.['sambalpur-lab'][0].id).toBe('tb-ok')
    expect(restored.values).toEqual({ name: 'Debashish' })
  })

  it('round-trips what buildBackup wrote', async () => {
    const box = { id: 'tb-1', text: 'Submitted to', xMm: 20, yMm: 30, widthMm: 50, heightMm: 12 }
    const blob = buildBackup({ accentColor: '#123456', textBoxesByTemplate: { t: [box] } }, { name: 'Debashish' })
    const restored = restoreBackup(await blob.text())
    expect(restored.overrides).toEqual({ accentColor: '#123456', textBoxesByTemplate: { t: [box] } })
    expect(restored.values).toEqual({ name: 'Debashish' })
  })
})
