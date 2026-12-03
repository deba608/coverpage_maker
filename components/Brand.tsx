import Link from 'next/link'

/**
 * The product wordmark. Uses a real page glyph instead of a letter tile so the
 * identity reads as a document tool at a glance.
 */
export function Brand({ heading = false }: { heading?: boolean }) {
  const Name = heading ? 'h1' : 'p'

  return (
    <Link href="/" className="brand" aria-label="Coverpage Maker home">
      <svg className="brand-mark" viewBox="0 0 40 40" aria-hidden="true">
        <rect width="40" height="40" rx="11" fill="#18244d" />
        <path
          d="M13.75 9.75h8.6l5.9 5.9V29a1.75 1.75 0 0 1-1.75 1.75h-11.5A1.75 1.75 0 0 1 13.25 29V10.5a.75.75 0 0 1 .5-.75Z"
          fill="none"
          stroke="#fffefb"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d="M22 9.75v6h6"
          fill="none"
          stroke="#fffefb"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d="M17 21.5h6.5M17 25h4.5"
          stroke="#e4b5ac"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
      <span className="min-w-0">
        <Name className="brand-name">Coverpage Maker</Name>
        <span className="brand-tag">Print-ready A4 coverpages</span>
      </span>
    </Link>
  )
}
