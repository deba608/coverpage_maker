'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { LayoutComponent, TemplateMeta, TemplateValues } from '@/lib/templates/types'
import { DynamicForm, isComplete } from './DynamicForm'
import { TemplateWordEditor } from './TemplateWordEditor'
import type { LayoutProps } from '@/lib/templates/types'
import { Preview } from './Preview'
import Link from 'next/link'
import { CustomizePanel } from './CustomizePanel'
import { BulkPanel } from './BulkPanel'
import { ElementSelector, type EditorMode } from './ElementSelector'
import { EditorGuide } from './EditorGuide'
import { useLocalStorage } from '@/lib/useLocalStorage'
import { applyOverrides, hasOverrides, type BrandOverrides, type FieldOverride } from '@/lib/customize'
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
  const [sharedValues, setSharedValues] = useLocalStorage<TemplateValues>('coverpage:values', {})
  const [overrides, setOverridesRaw] = useLocalStorage<BrandOverrides>(
    'coverpage:overrides-shared',
    {},
  )
  const [undoStack, setUndoStack] = useState<BrandOverrides[]>([])
  const [redoStack, setRedoStack] = useState<BrandOverrides[]>([])
  const [downloading, setDownloading] = useState(false)
  // Preview zoom, fed back by <Preview> - drag math converts screen px to mm
  // with it. Starts at the same default Preview uses pre-measurement.
  const [previewScale, setPreviewScale] = useState(0.5)
  const onScale = useCallback((s: number) => setPreviewScale(s), [])
  // Inline editing session: which field's value is being typed on the page.
  // Lives with the other hooks - it must not sit below the early returns.
  const [editorMode, setEditorMode] = useState<EditorMode>('position')
  const [wordKey, setWordKey] = useState<string | null>(null)
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [editingBrandKey, setEditingBrandKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  useEffect(() => {
    if (editorMode === 'page') return
    function save() {
      try {
        localStorage.setItem('coverpage:overrides-shared', JSON.stringify(overrides))
      } catch {
        setError('Browser storage is full or unavailable. Export a backup to keep your edits.')
      }
    }
    function shortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        save()
      }
    }
    const timer = window.setInterval(save, 30_000)
    window.addEventListener('keydown', shortcut)
    return () => { window.clearInterval(timer); window.removeEventListener('keydown', shortcut) }
  }, [editorMode, overrides])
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

  const meta = applyOverrides(baseMeta, overrides)

  const entries = meta.brand.wordEntries ?? {}
  const values = { ...sharedValues }
  for (const field of meta.fields) {
    const entry = entries['field:' + field.key]
    if (entry) values[field.key] = entry.text
  }

  function setValues(next: TemplateValues) {
    const updated = { ...entries }
    for (const field of meta.fields) {
      if (next[field.key] !== values[field.key]) delete updated['field:' + field.key]
    }
    if (Object.keys(updated).length !== Object.keys(entries).length) {
      setOverridesRaw({ ...overrides, wordByTemplate: { ...overrides.wordByTemplate, [meta.id]: updated } })
    }
    const changed = Object.fromEntries(Object.entries(next).filter(([key, value]) => value !== values[key]))
    setSharedValues({ ...sharedValues, ...changed })
  }

  const editWord: LayoutProps['editWord'] = (key, source, fallback, content) => {
    if (wordKey === key) return (
      <TemplateWordEditor key={key} source={source} content={content} onChange={(content, text) => {
        setOverridesRaw(previous => ({
          ...previous,
          wordByTemplate: { ...previous.wordByTemplate, [meta.id]: {
            ...previous.wordByTemplate?.[meta.id], [key]: { content, text, source },
          } },
        }))
      }} />
    )
    return <span className="word-target" data-word-key={key} tabIndex={0} onKeyDown={event => {
      if (event.target === event.currentTarget && event.key === 'Enter') { event.preventDefault(); setWordKey(key) }
    }}>{fallback}</span>
  }

  const complete = isComplete(meta.fields, values)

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
    } else {
      const elements = overrides.elementsByTemplate?.[meta.id]
      setOverrides({ ...overrides, elementsByTemplate: {
        ...overrides.elementsByTemplate,
        [meta.id]: { ...elements, [key]: { ...meta.brand.textElements?.[key], text: trimmed.slice(0, 300) } },
      } })
    }
    setEditingBrandKey(null)
  }

  function setOverrides(next: BrandOverrides, continueDrag = false) {
    if (JSON.stringify(next) === JSON.stringify(overrides)) return
    if (!continueDrag) {
      setUndoStack(stack => [...stack.slice(-49), overrides])
      setRedoStack([])
    }
    setOverridesRaw(next)
  }

  function undo() {
    const previous = undoStack.at(-1)
    if (!previous) return
    setUndoStack(stack => stack.slice(0, -1))
    setRedoStack(stack => [...stack, overrides])
    setOverridesRaw(previous)
  }

  function redo() {
    const next = redoStack.at(-1)
    if (!next) return
    setRedoStack(stack => stack.slice(0, -1))
    setUndoStack(stack => [...stack, overrides])
    setOverridesRaw(next)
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
    const blob = buildBackup(overrides, sharedValues)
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
      setOverrides({ ...overrides, ...restored.overrides })
      setSharedValues({ ...sharedValues, ...restored.values })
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
    const { url, imagesStripped, tooLong } = buildShareUrl(meta)
    const copied = await copyText(url)
    if (!copied) {
      setNotice(
        `Could not reach the clipboard. Open ${url} in a new tab and copy it from the address bar.`,
      )
      return
    }
    setNotice(
      tooLong
        ? 'Share link copied, but this template is too big for chat apps - send the backup file instead.'
        : imagesStripped
          ? 'Share link copied. Uploaded images were too large to fit in a link - the recipient adds their own.'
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
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:py-4">
      <section aria-label="Templates" className="mb-6">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex w-full min-w-0 items-center gap-2 text-xs text-pencil sm:w-auto">
            Template
            <select value={meta.id} onChange={event => { setWordKey(null); setTemplateId(event.target.value) }}
              className="min-w-0 max-w-full flex-1 rounded border border-rule bg-sheet px-2 py-2 text-base text-ink sm:flex-none sm:py-1 sm:text-sm">
              {all.map(template => <option key={template.id} value={template.id}>{template.name}</option>)}
            </select>
          </label>
          <Link href="/import" className="text-xs text-pencil hover:underline">Import template</Link>
          {customIds.has(meta.id) && (
            <button type="button" onClick={() => removeCustom(meta.id)} className="text-xs text-pencil hover:underline">
              Remove template
            </button>
          )}
          <div className="template-actions flex flex-wrap items-center gap-2 sm:ml-auto">
            <EditorGuide />
            {customIds.has(meta.id) && (
              <button type="button" className="btn-ghost !px-2.5 !py-1 !text-xs" onClick={shareCurrent}>
                Share this template (copy link)
              </button>
            )}
            <button type="button" className="btn-ghost !px-2.5 !py-1 !text-xs" onClick={exportBackup}>
              Export backup
            </button>
            <button type="button" className="btn-ghost !px-2.5 !py-1 !text-xs" onClick={() => restoreRef.current?.click()}>
              Restore backup
            </button>
            <input
              ref={restoreRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => importBackup(e.target.files?.[0])}
            />
          </div>
        </div>
        {missingSelected && (
          <p className="mt-3 text-xs text-margin">
            The selected template is no longer available in this browser - showing{' '}
            {resolved.meta.name} instead.
          </p>
        )}
        {notice && <p className="mt-2 text-xs text-pencil">{notice}</p>}
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-2 lg:gap-y-0">
        <section aria-label="Preview" className="min-w-0 lg:contents">
          <ElementSelector
            key={meta.id}
            templateId={meta.id}
            editorMode={editorMode}
            activeWordKey={wordKey}
            onSelectWord={setWordKey}
            onModeChange={mode => {
              setEditingKey(null)
              setEditingBrandKey(null)
              setWordKey(null)
              setEditorMode(mode)
            }}
            brand={baseMeta.brand}
            overrides={overrides}
            onChange={setOverrides}
            meta={baseMeta}
            tabs={getLayout(baseMeta.layout)?.tabs}
            onRequestEdit={setEditingKey}
            onRequestBrandEdit={setEditingBrandKey}
            scale={previewScale}
            onUndo={undo}
            onRedo={redo}
            canUndo={undoStack.length > 0}
            canRedo={redoStack.length > 0}
          >
            <Preview onScale={onScale}>
              <div onDoubleClick={event => {
                if (editorMode !== 'text' || (event.target as HTMLElement).closest('.word-target, .word-region-input, img, button')) return
                const rect = event.currentTarget.firstElementChild?.getBoundingClientRect()
                if (!rect?.width || !rect.height) return
                const xMm = Math.min(200, Math.max(0, (event.clientX - rect.left) * 210 / rect.width))
                const yMm = Math.min(290, Math.max(0, (event.clientY - rect.top) * 297 / rect.height))
                if ((meta.brand.textBoxes?.length ?? 0) >= 50) { setNotice('This template already has 50 text boxes.'); return }
                const id = crypto.randomUUID()
                const box = { id, text: '', xMm, yMm, widthMm: Math.min(75, 210 - xMm), heightMm: 12, sizePt: 20 }
                setOverrides({ ...overrides, textBoxesByTemplate: { ...overrides.textBoxesByTemplate,
                  [meta.id]: [...(meta.brand.textBoxes ?? []), box] } })
                setWordKey('box:' + id)
              }}>
              <Component
                editWord={editorMode !== 'page' ? editWord : undefined}
                brand={meta.brand}
                fields={meta.fields}
                values={values}
                positionHandles={editorMode === 'position'}
                interactive
                editingKey={editingKey}
                onCommitEdit={commitEdit}
                onCancelEdit={() => setEditingKey(null)}
                editingBrandKey={editingBrandKey}
                onCommitBrandEdit={commitBrandEdit}
                onCancelBrandEdit={() => setEditingBrandKey(null)}
              />
              </div>
            </Preview>
          </ElementSelector>
        </section>

        <section aria-label="Your details" className="ruled-card p-4 pl-10 sm:p-6 sm:pl-14 lg:col-start-2 lg:row-start-2 lg:flex lg:flex-col lg:self-stretch lg:[contain:size]">
          <div className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-2">
            <h2 className="mb-4 text-base">Your details</h2>
            <DynamicForm
              fields={meta.fields}
              values={values}
              onChange={setValues}
              onEditField={(key: string, patch: FieldOverride) => {
                const currentEdits = overrides.fieldEditsByTemplate?.[meta.id] ?? {}
                setOverrides({
                  ...overrides,
                  fieldEditsByTemplate: {
                    ...overrides.fieldEditsByTemplate,
                    [meta.id]: {
                      ...currentEdits,
                      [key]: { ...currentEdits[key], ...patch },
                    },
                  },
                })
              }}
              onDeleteField={(key: string) => {
                const custom = overrides.fieldsByTemplate?.[meta.id] ?? []
                if (custom.some((f) => f.key === key)) {
                  const nextCustom = custom.filter((f) => f.key !== key)
                  const fieldsByTemplate = { ...overrides.fieldsByTemplate }
                  if (nextCustom.length > 0) fieldsByTemplate[meta.id] = nextCustom
                  else delete fieldsByTemplate[meta.id]
                  setOverrides({ ...overrides, fieldsByTemplate })
                  return
                }
                const hidden = overrides.hiddenFieldsByTemplate?.[meta.id] ?? []
                if (hidden.includes(key)) return
                setOverrides({
                  ...overrides,
                  hiddenFieldsByTemplate: {
                    ...overrides.hiddenFieldsByTemplate,
                    [meta.id]: [...hidden, key],
                  },
                })
              }}
              deletedFields={baseMeta.fields.filter((f) =>
                (overrides.hiddenFieldsByTemplate?.[meta.id] ?? []).includes(f.key),
              )}
              onRestoreField={(key: string) => {
                const remaining = (overrides.hiddenFieldsByTemplate?.[meta.id] ?? []).filter((k) => k !== key)
                const hiddenFieldsByTemplate = { ...overrides.hiddenFieldsByTemplate }
                if (remaining.length > 0) hiddenFieldsByTemplate[meta.id] = remaining
                else delete hiddenFieldsByTemplate[meta.id]
                setOverrides({ ...overrides, hiddenFieldsByTemplate })
              }}
            />



            <CustomizePanel brand={baseMeta.brand} overrides={overrides} onChange={setOverrides} />
            <BulkPanel meta={meta} formValues={values} buildRequestBase={buildRequestBase} />
          </div>

          <div className="mt-8 shrink-0 border-t border-rule pt-6 lg:mt-4">
            <button
              type="button"
              data-guide-download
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
