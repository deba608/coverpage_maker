import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

const { usePathname } = vi.hoisted(() => ({ usePathname: vi.fn() }))
vi.mock('next/navigation', () => ({ usePathname }))

import { Navbar } from './Navbar'

describe('Navbar', () => {
  it('marks the active link with aria-current', () => {
    usePathname.mockReturnValue('/import')
    render(<Navbar />)

    expect(screen.getByRole('link', { name: 'Import' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(screen.getByRole('link', { name: 'Templates' })).not.toHaveAttribute(
      'aria-current',
    )
  })

  it('keeps sub-routes of a section current', () => {
    usePathname.mockReturnValue('/import/review')
    render(<Navbar />)

    expect(screen.getByRole('link', { name: 'Import' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(screen.getByRole('link', { name: 'Templates' })).not.toHaveAttribute(
      'aria-current',
    )
  })
})
