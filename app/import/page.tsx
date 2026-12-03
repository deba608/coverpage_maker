import { ImportEditor } from '@/components/ImportEditor'

export const metadata = { title: 'Import a template - Coverpage Maker' }

export default function ImportPage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <header className="mb-8">
        <h1 className="text-lg sm:text-xl font-semibold leading-tight text-ink font-[family-name:var(--font-display)]">
          Import your college&apos;s coverpage
        </h1>
        <p className="mt-2 max-w-xl text-sm">
          Drop the PDF you already use. The college name, seal, and the blanks you fill in are
          picked out automatically - check them, fix anything, save.
        </p>
      </header>
      <ImportEditor />
    </div>
  )
}
