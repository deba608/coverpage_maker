'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { LayoutComponent, TemplateMeta, TemplateValues } from '@/lib/templates/types'
import { DynamicForm, isComplete } from './DynamicForm'
import { Preview } from './Preview'
import { TemplatePicker } from './TemplatePicker'
import { CustomizePanel } from './CustomizePanel'
import { BulkPanel } from './BulkPanel'
import { ElementSelector } from './ElementSelector'
import { useLocalStorage } from '@/lib/useLocalStorage'
import { useHistory } from '@/lib/useHistory'
import { applyOverrides, hasOverrides, type OverridesByTemplate } from '@/lib/customize'
import { getTemplate } from '@/lib/templates/registry'
import { getLayout } from '@/lib/layouts/registry'
import { deleteCustomTemplate, listCustomTemplates, saveCustomTemplate } from '@/lib/import/storage'
import { buildBackup, restoreBackup } from '@/lib/backup'
import { buildShareUrl, clearShareHash, copyText, readSharedTemplate } from '@/lib/share'

/**
 * The whole client app. One values object is shared across templates, so
 * switching templates keeps any field the new template also defines -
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
  // Preview zoom, fed back by <Preview> - drag math converts screen px to mm
  // with it. Starts at the same default Preview uses pre-measurement.
  const [previewScale, setPreviewScale] = useState(0.5)
  const onScale = useCallback((s: number) => setPreviewScale(s), [])
  // Inline editing session: which field's value is being typed on the page.
  // Lives with the other hooks - it must not sit below the early returns.
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [editingBrandKey, setEditingBrandKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const restoreRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    // Deliberate one-time post-mount read - localStorage does not exist on the
    // server, and reading it during render would break hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCustomTemplates(listCustomTemplates())

    // Share links carry a template in the URL fragment. Ask before adopting -
    // a link is untrusted input even after schema validation.
    const shared = readSharedTemplate()
    if (shared && window.confirm(`Add the shared template "${shared.name}"?`)) {
      if (saveCustomTemplate(shared)) {
        setCustomTemplates(listCustomTemplates())
        setTemplateId(shared.id)
      } else {
        setNotice('Storage is full or unavailable - the shared template could not be saved.')
      }
    }
    if (shared) clearShareHash()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only intake
  }, [])

  const all = [...templates, ...customTemplates]
  const customIds = new Set(customTemplates.map((t) => t.id))

  // A template id saved in localStorage can go stale (cleared storage, an
  // import that failed to save). Fall back to the first builtin - but say so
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
  const meta = applyOverrides(baseMeta, overrides)

  const complete = isComplete(meta.fields, values)

  const undoStack = useRef<string[]>([])
  const redoStack = useRef<string[]>([])
  const lastSnapshot = useRef(JSON.stringify(overrides))
  const canUndo = undoStack.current.length > 0
  const canRedo = redoStack.current.length > 0

  function commitEdit(key: string, raw: string) {
    setValues({ ...values, [key]: raw.trim() })
    setEditingKey(null)
  }

  function commitBrandEdit(key: string, raw: string) {
    const trimmed = raw.trim()
    if (key.startsWith('institution.')) {
      const idx = Number(key.split('.')[1])
      const inst = [...(overrides.institution ?? baseMeta.brand.institution)]
      inst[idx] = trimmed
      setOverrides({ ...overrides, institution: inst })
    } else if (key === 'address') {
      setOverrides({ ...overrides, address: trimmed })
    } else if (key === 'detailsHeading') {
      setOverrides({ ...overrides, detailsHeading: trimmed })
    } else if (key === 'docType') {
      setOverrides({ ...overrides, docType: trimmed })
    } else if (key === 'docConnector') {
      setOverrides({ ...overrides, docConnector: trimmed })
    }
    setEditingBrandKey(null)
  }

  function setOverrides(next: (typeof overridesById)[string]) {
    const snap = JSON.stringify(next)
    if (snap !== lastSnapshot.current) {
      undoStack.current.push(lastSnapshot.current)
      if (undoStack.current.length > 50) undoStack.current.shift()
      redoStack.current = []
      lastSnapshot.current = snap
    }
    setOverridesById({ ...overridesById, [baseMeta.id]: next })
  }

  function undo() {
    const prev = undoStack.current.pop()
    if (prev === undefined) return
    redoStack.current.push(lastSnapshot.current)
    lastSnapshot.current = prev
    setOverridesById({ ...overridesById, [baseMeta.id]: JSON.parse(prev) })
  }

  function redo() {
    const next = redoStack.current.pop()
    if (next === undefined) return
    undoStack.current.push(lastSnapshot.current)
    lastSnapshot.current = next
    setOverridesById({ ...overridesById, [baseMeta.id]: JSON.parse(next) })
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
        ? 'Share link copied. The seal image was too large to fit in a link - the recipient adds their own.'
        : 'Share link copied to the clipboard.',
    )
  }

  function removeCustom(id: string) {
    if (!deleteCustomTemplate(id)) {
      setNotice('Could not delete the template - browser storage refused.')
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
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <section aria-label="Templates" className="mb-6">
        <div className="mb-2 flex items-center gap-3">
          <h2 className="text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-pencil">
            Templates
          </h2>
          <select
            value={meta.id}
            onChange={(e) => setTemplateId(e.target.value)}
            className="rounded border border-rule bg-sheet px-2 py-1 text-xs text-ink"
          >
            {all.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}{customIds.has(t.id) ? ' (Imported)' : ''}
              </option>
            ))}
          </select>
        </div>
        <TemplatePicker
          templates={all}
          customIds={customIds}
          selectedId={meta.id}
          onSelect={setTemplateId}
          onDelete={removeCustom}
        />
        {missingSelected && (
          <p className="mt-3 text-xs text-margin">
            The selected template is no longer available in this browser - showing{' '}
            {resolved.meta.name} instead.
          </p>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {customIds.has(meta.id) && (
            <button type="button" className="btn-ghost" onClick={shareCurrent}>
              Share this template (copy link)
            </button>
          )}
          <button type="button" className="btn-ghost" onClick={exportBackup}>
            Export backup
          </button>
          <button type="button" className="btn-ghost" onClick={() => restoreRef.current?.click()}>
            Restore backup
          </button>
          <input
            ref={restoreRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => importBackup(e.target.files?.[0])}
          />
          {notice && <p className="w-full text-xs text-pencil">{notice}</p>}
        </div>
      </section>

      <div className="grid items-start gap-8 lg:grid-cols-[1fr_minmax(280px,400px)]">
        <section aria-label="Preview" className="min-w-0 lg:sticky lg:top-8">
          <ElementSelector
            brand={baseMeta.brand}
            overrides={overrides}
            onChange={setOverrides}
            tabs={getLayout(baseMeta.layout)?.tabs}
            onRequestEdit={setEditingKey}
            onRequestBrandEdit={setEditingBrandKey}
            scale={previewScale}
            onUndo={undo}
            onRedo={redo}
            canUndo={canUndo}
            canRedo={canRedo}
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
                editingBrandKey={editingBrandKey}
                onCommitBrandEdit={commitBrandEdit}
                onCancelBrandEdit={() => setEditingBrandKey(null)}
              />
            </Preview>
          </ElementSelector>
        </section>

        <section aria-label="Your details" className="ruled-card p-6 pl-14">
          <h2 className="mb-4 text-base">Your details</h2>
          <DynamicForm fields={meta.fields} values={values} onChange={setValues} />

          <CustomizePanel brand={baseMeta.brand} overrides={overrides} onChange={setOverrides} />
          <BulkPanel meta={meta} formValues={values} buildRequestBase={buildRequestBase} />

          <div className="mt-8 border-t border-rule pt-6">
            <button
              type="button"
              onClick={download}
              disabled={!complete || downloading}
              className="btn-ink w-full"
            >
              {downloading ? 'Preparing your PDF…' : 'Download PDF'}
            </button>

            {!complete && (
              <p className="mt-2 text-xs">
                Fields marked <span className="font-semibold text-margin">*</span> are needed for the
                download.
              </p>
            )}
            {error && (
              <p className="mt-2 text-xs text-margin">
                {error} You can also print this page with Ctrl+P - the preview prints as the full
                A4 sheet.
              </p>
            )}
          </div>
        </section>
      </div>

      {/* Unscaled copy used only by Ctrl+P - the fallback when /api/render fails. */}
      <div className="print-only" aria-hidden>
        <Component brand={meta.brand} fields={meta.fields} values={values} />
      </div>
    </div>
  )
}
