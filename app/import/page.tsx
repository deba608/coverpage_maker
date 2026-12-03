import Link from 'next/link'
import { ImportEditor } from '@/components/ImportEditor'
import { Brand } from '@/components/Brand'
import { IconArrowLeft } from '@/components/icons'

export const metadata = { title: 'Import a template — Coverpage Maker' }

export default function ImportPage() {
  return (
    <>
      <header className="app-bar">
        <div className="app-bar-inner">
          <Brand />
          <Link href="/" className="btn-secondary btn-sm">
            <IconArrowLeft className="h-3.5 w-3.5" />
            Back to templates
          </Link>
        </div>
      </header>

      <main className="app-main">
        <div className="page-intro">
          <p className="field-label">Import</p>
          <h1 className="page-title">Bring your college&apos;s coverpage</h1>
          <p className="page-lede">
            Drop the PDF you already use. The college name, seal, and the blanks you fill in are
            picked out automatically — check them, fix anything, save.
          </p>
        </div>
        <ImportEditor />
      </main>
    </>
  )
}
