'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import type { LayoutComponent, TemplateMeta, TemplateValues } from '@/lib/templates/types'
import { DynamicForm, isComplete } from './DynamicForm'
import { Preview } from './Preview'
import { TemplatePicker } from './TemplatePicker'
import { CustomizePanel } from './CustomizePanel'
import { BulkPanel } from './BulkPanel'
import { ElementSelector } from './ElementSelector'
import { Brand } from './Brand'
import { IconAlert, IconDownload, IconFilePlus, IconShare, IconUpload } from './icons'
import { useLocalStorage } from '@/lib/useLocalStorage'
import { applyOverrides, hasOverrides, type OverridesByTemplate } from '@/lib/customize'
import { getTemplate } from '@/lib/templates/registry'
import { getLayout } from '@/lib/layouts/registry'
import { deleteCustomTemplate, listCustomTemplates, saveCustomTemplate } from '@/lib/import/storage'
import { buildBackup, restoreBackup } from '@/lib/backup'
import { buildShareUrl, clearShareHash, copyText, readSharedTemplate } from '@/lib/share'

/**
 * The whole client app. One values object is shared across templates, so
 * switching templates keeps any field the new template also defines —
 * name/roll/branch carry over for free.
 *
 * Imported templates come from this browser's localStorage; downloading one
 * sends its definition inline to /api/render instead of a registry id.
 */
export function App({ templates }: { templates: TemplateMeta[] }) {
  const [customTemplates, setCustomTemplates] = useState<TemplateMeta[]>([])
  const [templateId, setTemplateId] = useLocalStorage('coverpage:template', templates[0]?.id ?? '')
  const [values, setValues] = useLocalStorage<TemplateValues>('coverpage:values', {})
  const [overridesById, setOverridesById] = useLocalStorage<OverridesByTemplate>(
    'coverpage:overrides',
    {},
  )
  const [downloading, setDownloading] = useState(false)
  // Preview zoom, fed back by <Preview> — drag math converts screen px to mm
  // with it. Starts at the same default Preview uses pre-measurement.
  const [previewScale, setPreviewScale] = useState(0.5)
  const onScale = useCallback((s: number) => setPreviewScale(s), [])
  // Inline editing session: which field's value is being typed on the page.
  // Lives with the other hooks — it must not sit below the early returns.
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const restoreRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    // Deliberate one-time post-mount read — localStorage does not exist on the
    // server, and reading it during render would break hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCustomTemplates(listCustomTemplates())

    // Share links carry a template in the URL fragment. Ask before adopting —
    // a link is untrusted input even after schema validation.
    const shared = readSharedTemplate()
    if (shared && window.confirm(`Add the shared template "${shared.name}"?`)) {
      if (saveCustomTemplate(shared)) {
        setCustomTemplates(listCustomTemplates())
        setTemplateId(shared.id)
      } else {
        setNotice('Storage is full or unavailable — the shared template could not be saved.')
      }
    }
    if (shared) clearShareHash()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only intake
  }, [])

  const all = [...templates, ...customTemplates]
  const customIds = new Set(customTemplates.map((t) => t.id))

  // A template id saved in localStorage can go stale (cleared storage, an
  // import that failed to save). Fall back to the first builtin — but say so
  // instead of silently swapping the user's template.
  const resolved = resolve(templateId) ?? resolve(templates[0]?.id ?? '')
  const missingSelected = templateId !== '' && resolved !== undefined && templateId !== resolved.meta.id
  function resolve(id: string): { meta: TemplateMeta; Component: LayoutComponent } | undefined {
    const builtin = getTemplate(id)
    if (builtin) return builtin
    const custom = customTemplates.find((t) => t.id === id)
    if (!custom || custom.layout === 'custom') return undefined
    const layout = getLayout(custom.layout)
    return layout ? { meta: custom, Component: layout.Component } : undefined
  }
  if (!resolved) return null
  const { meta: baseMeta, Component } = resolved

  const overrides = overridesById[baseMeta.id] ?? {}
  // Everything below — preview, print copy, single and bulk downloads — sees
  // the same customized meta, so what you see is always what prints.
  const meta = applyOverrides(baseMeta, overrides)

  const complete = isComplete(meta.fields, values)

  function commitEdit(key: string, raw: string) {
    setValues({ ...values, [key]: raw.trim() })
    setEditingKey(null)
  }

  function setOverrides(next: (typeof overridesById)[string]) {
    setOverridesById({ ...overridesById, [baseMeta.id]: next })
  }

  // Overridden templates must travel inline: the registry copy on the server
  // doesn't know about this browser's customizations. Callers add `values`
  // (single) or `rows` (merged bulk) on top.
  function buildRequestBase(): object {
    return customIds.has(meta.id) || hasOverrides(overrides)
      ? { meta }
      : { templateId: meta.id }
  }

  function exportBackup() {
    const blob = buildBackup(overridesById, values)
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'coverpage-backup.json'
    a.click()
    URL.revokeObjectURL(url)
  }

  async function importBackup(file: File | undefined) {
    if (!file) return
    setNotice(null)
    try {
      const restored = restoreBackup(await file.text())
      setCustomTemplates(listCustomTemplates())
      setOverridesById({ ...overridesById, ...restored.overrides })
      setValues({ ...values, ...restored.values })
      setNotice(
        `Backup restored: ${restored.templates.length} template${
          restored.templates.length === 1 ? '' : 's'
        }, settings, and form values.` +
          (restored.failedSaves > 0
            ? ` ${restored.failedSaves} template${
                restored.failedSaves === 1 ? '' : 's'
              } could not be saved (storage full or unavailable).`
            : ''),
      )
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Could not read that backup file')
    } finally {
      if (restoreRef.current) restoreRef.current.value = ''
    }
  }

  async function shareCurrent() {
    const { url, logoStripped } = buildShareUrl(meta)
    const copied = await copyText(url)
    if (!copied) {
      setNotice(
        `Could not reach the clipboard. Open ${url} in a new tab and copy it from the address bar.`,
      )
      return
    }
    setNotice(
      logoStripped
        ? 'Share link copied. The seal image was too large to fit in a link — the recipient adds their own.'
        : 'Share link copied to the clipboard.',
    )
  }

  function removeCustom(id: string) {
    if (!deleteCustomTemplate(id)) {
      setNotice('Could not delete the template — browser storage refused.')
      return
    }
    setCustomTemplates((prev) => prev.filter((t) => t.id !== id))
    if (templateId === id) setTemplateId(templates[0]?.id ?? '')
  }

  async function download() {
    setDownloading(true)
    setError(null)
    try {
      const body = { ...buildRequestBase(), values }
      const res = await fetch('/api/render', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? `HTTP ${res.status}`)

      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${(values.name ?? 'coverpage').replace(/[^\w-]+/g, '_')}.pdf`
      a.click()
      URL.revokeObjectURL(url)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Download failed')
    } finally {
      setDownloading(false)
    }
  }

  return (
    <>
      <header className="app-bar">
        <div className="app-bar-inner">
          <Brand heading />
          <div className="app-actions">
            <span className="autosave">
              <span className="autosave-dot" aria-hidden />
              Autosaved
            </span>
            <button type="button" className="btn-ghost btn-sm" onClick={exportBackup}>
              <IconDownload className="h-3.5 w-3.5" />
              Export
            </button>
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={() => restoreRef.current?.click()}
            >
              <IconUpload className="h-3.5 w-3.5" />
              Restore
            </button>
            <Link href="/import" className="btn-primary btn-sm">
              <IconFilePlus className="h-3.5 w-3.5" />
              <span>
                Import<span className="hidden sm:inline"> template</span>
              </span>
            </Link>
            <input
              ref={restoreRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => importBackup(e.target.files?.[0])}
            />
          </div>
        </div>
      </header>

      <main className="app-main">
        {notice && (
          <div className="notice-bar" role="status">
            <IconAlert className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
            <span>{notice}</span>
          </div>
        )}

        <section aria-label="Templates" className="mb-8">
          <div className="section-head">
            <div>
              <h2 className="section-title">Templates</h2>
              <p className="section-sub">Choose a coverpage — your details carry across.</p>
            </div>
            <span className="chip">{all.length} available</span>
          </div>
          <TemplatePicker
            templates={all}
            customIds={customIds}
            selectedId={meta.id}
            onSelect={setTemplateId}
            onDelete={removeCustom}
          />
          {missingSelected && (
            <p className="alert alert-warn mt-3" role="status">
              The selected template is no longer available in this browser — showing{' '}
              {resolved.meta.name} instead.
            </p>
          )}
          {customIds.has(meta.id) && (
            <div className="mt-3">
              <button type="button" className="btn-ghost btn-sm" onClick={shareCurrent}>
                <IconShare className="h-3.5 w-3.5" />
                Share this template
              </button>
            </div>
          )}
        </section>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(340px,400px)_minmax(0,1fr)] lg:gap-8">
          <section aria-label="Your details" className="panel p-5 sm:p-6">
            <div className="panel-head">
              <div>
                <h2 className="panel-title">Your details</h2>
                <p className="panel-sub">These print on every copy.</p>
              </div>
              <span className={complete ? 'status status-ready' : 'status status-draft'}>
                {complete ? 'Ready' : 'Incomplete'}
              </span>
            </div>

            <DynamicForm fields={meta.fields} values={values} onChange={setValues} />

            <CustomizePanel brand={baseMeta.brand} overrides={overrides} onChange={setOverrides} />
            <BulkPanel meta={meta} formValues={values} buildRequestBase={buildRequestBase} />

            <div className="mt-6 border-t border-rule pt-6">
              <button
                type="button"
                onClick={download}
                disabled={!complete || downloading}
                aria-busy={downloading}
                className="btn-primary btn-lg w-full"
              >
                <IconDownload className="h-4 w-4" />
                {downloading ? 'Preparing your PDF…' : 'Download PDF'}
              </button>

              {!complete ? (
                <p className="helper mt-2.5">
                  Fields marked <span className="font-semibold text-margin">*</span> are required to
                  download.
                </p>
              ) : (
                <p className="helper mt-2.5">A4 sheet · print at 100% — do not scale.</p>
              )}
              {error && (
                <p className="alert alert-danger mt-3">
                  {error} You can also print this page with Ctrl+P — the preview prints as the full
                  A4 sheet.
                </p>
              )}
            </div>
          </section>

          <section aria-label="Preview" className="min-w-0 lg:sticky lg:top-24">
            <div className="panel-head">
              <div>
                <h2 className="panel-title">Live preview</h2>
                <p className="panel-sub">Click a section to adjust · double-click text to type.</p>
              </div>
              <span className="chip">A4 · 210 × 297 mm</span>
            </div>
            <ElementSelector
              brand={baseMeta.brand}
              overrides={overrides}
              onChange={setOverrides}
              tabs={getLayout(baseMeta.layout)?.tabs}
              onRequestEdit={setEditingKey}
              scale={previewScale}
            >
              <Preview onScale={onScale}>
                <Component
                  brand={meta.brand}
                  fields={meta.fields}
                  values={values}
                  interactive
                  editingKey={editingKey}
                  onCommitEdit={commitEdit}
                  onCancelEdit={() => setEditingKey(null)}
                />
              </Preview>
            </ElementSelector>
          </section>
        </div>
      </main>

      <footer className="app-footer">
        <span>Local-first — templates and details stay in this browser.</span>
        <span>Print at 100% · A4</span>
      </footer>

      {/* Unscaled copy used only by Ctrl+P — the fallback when /api/render fails. */}
      <div className="print-only" aria-hidden>
        <Component brand={meta.brand} fields={meta.fields} values={values} />
      </div>
    </>
  )
}
