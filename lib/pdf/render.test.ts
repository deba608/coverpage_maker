// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

// render.ts is server-only; vitest is not a Server Component bundler.
vi.mock('server-only', () => ({}))

import { applyOverrides } from '@/lib/customize'
import { getTemplate } from '@/lib/templates/registry'
import { buildHtml } from './render'

const base = getTemplate('sambalpur-lab')!
const values = {
  labName: 'CN LAB',
  semester: '4th Semester',
  name: 'Debashish Pradhan',
  rollNo: '24BTCSE04',
  section: 'A',
  branch: 'CSE',
}

/**
 * These cover the hand-off to Chromium: the HTML must be self-contained and
 * must carry everything the preview showed - including user-added content that
 * the inline-meta schema path receives from the browser.
 */
describe('buildHtml', () => {
  it('renders user text boxes and embeds fonts as data URIs', async () => {
    const meta = applyOverrides(base.meta, {
      textBoxesByTemplate: {
        [base.meta.id]: [
          { id: 'tb-test', text: 'Submitted to', xMm: 20, yMm: 30, widthMm: 50, heightMm: 12 },
        ],
      },
    })
    const html = await buildHtml({ meta, Component: base.Component }, values)
    expect(html).toContain('Submitted to')
    expect(html).toContain('data:font/woff2;base64,')
  })

  it('renders one page root per bulk row', async () => {
    const html = await buildHtml(base, [values, { ...values, name: 'Second Student' }])
    expect(html.match(/class="cs-page"/g)).toHaveLength(2)
    expect(html).toContain('Second Student')
  })
})
