'use client'

/* eslint-disable @next/next/no-img-element -- logo preview is a data URI. */
import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { FieldDef, SlotId, TemplateMeta } from '@/lib/templates/types'
import { templateMetaSchema } from '@/lib/templates/schema'
import { getLayout } from '@/lib/layouts/registry'
import { classify } from '@/lib/import/classify'
import { parsePdf } from '@/lib/import/parsePdf'
import { saveCustomTemplate } from '@/lib/import/storage'
import { fileToLogoDataUri } from '@/lib/customize'
import { IconUpload } from './icons'
import { Preview } from './Preview'

type Stage = { step: 'drop' } | { step: 'parsing' } | { step: 'edit'; meta: TemplateMeta }

/**
 * The importer: drop a coverpage PDF, get a guessed template, correct it, save.
 * Everything runs in this browser — the PDF never leaves the machine.
 */
export function ImportEditor() {
  const router = useRouter()
  const [stage, setStage] = useState<Stage>({ step: 'drop' })
  const [dragOver, setDragOver] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  async function handleFile(file: File | undefined) {
    if (!file) return
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setProblem('That is not a PDF. Export your coverpage as PDF and try again.')
      return
    }
    setProblem(null)
    setStage({ step: 'parsing' })
    try {
      const parsed = await parsePdf(file)
      const meta = classify(parsed.items, parsed.pageHeightMm)
      if (parsed.logo) meta.brand.logo = parsed.logo
      setStage({ step: 'edit', meta })
    } catch {
      setProblem('Could not read that PDF. If it is a scanned image, the text cannot be extracted — build the template by hand instead.')
      setStage({ step: 'drop' })
    }
  }

  if (stage.step === 'drop' || stage.step === 'parsing') {
    const parsing = stage.step === 'parsing'
    return (
      <div>
        <button
          type="button"
          disabled={parsing}
          onClick={() => fileInput.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => { e.preventDefault(); setDragOver(false); handleFile(e.dataTransfer.files[0]) }}
          className={`dropzone ${dragOver ? 'is-over' : ''}`}
        >
          <span>
            <span className="dropzone-icon">
              <IconUpload className="h-5 w-5" />
            </span>
            <span className="dropzone-title">
              {parsing ? 'Reading your coverpage…' : 'Drop your coverpage PDF here'}
            </span>
            <span className="dropzone-sub">
              {parsing
                ? 'Finding the college name, the seal, and the fields you fill in.'
                : 'or click to choose a file. It is read here in your browser — never uploaded.'}
            </span>
          </span>
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="application/pdf"
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
        {problem && <p className="alert alert-danger mt-3">{problem}</p>}
        <p className="helper mt-4">
          Works best with a PDF that has real text (exported from Word or Canva). A filled-in
          example beats a blank one — the sample values teach the importer which parts change.
        </p>
      </div>
    )
  }

  return <Editor initial={stage.meta} onSave={(meta) => {
    // Storage can refuse (private mode, quota) — stay on the editor with an
    // explanation instead of navigating away as if nothing happened.
    if (!saveCustomTemplate(meta)) {
      setProblem('Could not save — browser storage is full or unavailable.')
      setStage({ step: 'drop' })
      return
    }
    try {
      window.localStorage.setItem('coverpage:template', JSON.stringify(meta.id))
    } catch {
      // selection pointer is best-effort; the template itself is saved
    }
    router.push('/')
  }} />
}

function Editor({ initial, onSave }: { initial: TemplateMeta; onSave: (meta: TemplateMeta) => void }) {
  const [meta, setMeta] = useState(initial)
  const logoInput = useRef<HTMLInputElement>(null)
  const [logoProblem, setLogoProblem] = useState<string | null>(null)

  const layout = meta.layout !== 'custom' ? getLayout(meta.layout) : undefined
  const validation = templateMetaSchema.safeParse(meta)

  const setBrand = (patch: Partial<TemplateMeta['brand']>) =>
    setMeta((m) => ({ ...m, brand: { ...m.brand, ...patch } }))
  const setField = (i: number, patch: Partial<FieldDef>) =>
    setMeta((m) => ({ ...m, fields: m.fields.map((f, j) => (j === i ? { ...f, ...patch } : f)) }))
  const removeField = (i: number) =>
    setMeta((m) => ({ ...m, fields: m.fields.filter((_, j) => j !== i) }))
  const addField = () =>
    setMeta((m) => {
      // Length-based keys collide after a removal, and the schema rejects
      // duplicate keys — pick the first free number instead.
      const taken = new Set(m.fields.map((f) => f.key))
      let n = m.fields.length + 1
      while (taken.has(`field${n}`)) n++
      return {
        ...m,
        fields: [...m.fields, {
          key: `field${n}`, label: 'New field', slot: 'details',
          type: 'text', required: false, maxLength: 40,
        }],
      }
    })

  async function replaceLogo(file: File | undefined) {
    if (!file) return
    setLogoProblem(null)
    try {
      // Downscales to fit the render route's 1 MB asset cap; the raw-FileReader
      // path used to save oversize logos that then failed validation at save.
      const logo = await fileToLogoDataUri(file)
      setBrand({ logo })
    } catch (e) {
      setLogoProblem(e instanceof Error ? e.message : 'Could not read that image')
    }
  }

  // Sample values so the preview shows placeholders meaningfully.
  const sample = Object.fromEntries(meta.fields.map((f) => [f.key, f.placeholder ?? '']))

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(320px,440px)_1fr]">
      <div className="flex flex-col gap-6">
        <section className="panel p-5 sm:p-6">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">College header</h2>
              <p className="panel-sub">Printed the same on every copy.</p>
            </div>
          </div>
          {meta.brand.institution.map((line, i) => (
            <input key={i} className="field-input mb-2" value={line}
              aria-label={`Institution line ${i + 1}`}
              onChange={(e) => setBrand({
                institution: meta.brand.institution.map((l, j) => (j === i ? e.target.value : l)),
              })} />
          ))}
          <div className="mb-2 flex gap-2">
            {meta.brand.institution.length < 3 && (
              <button type="button" className="btn-ghost"
                onClick={() => setBrand({ institution: [...meta.brand.institution, ''] })}>
                Add line
              </button>
            )}
            {meta.brand.institution.length > 1 && (
              <button type="button" className="btn-ghost"
                onClick={() => setBrand({ institution: meta.brand.institution.slice(0, -1) })}>
                Remove line
              </button>
            )}
          </div>
          <input className="field-input mb-3" placeholder="Address (optional)"
            aria-label="Address" value={meta.brand.address ?? ''}
            onChange={(e) => setBrand({ address: e.target.value || undefined })} />

          <div className="flex items-center gap-3">
            {meta.brand.logo ? (
              <img src={meta.brand.logo} alt="College seal" className="h-14 w-14 rounded-md border border-rule bg-surface object-contain" />
            ) : (
              <span className="grid h-14 w-14 place-items-center rounded-md border border-dashed border-rule-strong text-[0.6rem] text-muted">
                no seal
              </span>
            )}
            <button type="button" className="btn-ghost" onClick={() => logoInput.current?.click()}>
              {meta.brand.logo ? 'Replace seal' : 'Add seal image'}
            </button>
            <input ref={logoInput} type="file" accept="image/png,image/jpeg,image/webp"
              className="hidden" onChange={(e) => replaceLogo(e.target.files?.[0])} />
          </div>
          {logoProblem && <p className="mt-2 text-xs text-margin">{logoProblem}</p>}
        </section>

        <section className="panel p-5 sm:p-6">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">Fields you fill in</h2>
              <p className="panel-sub">These become the form. Everything else stays fixed.</p>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            {meta.fields.map((f, i) => (
              <div key={i} className="rounded-lg border border-rule bg-surface p-3">
                <div className="mb-2 flex items-center gap-2">
                  <input className="field-input" value={f.label} aria-label="Field label"
                    onChange={(e) => setField(i, { label: e.target.value })} />
                  <button type="button" aria-label={`Remove ${f.label}`}
                    className="shrink-0 text-sm text-pencil hover:text-margin"
                    onClick={() => removeField(i)}>
                    ✕
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <select className="field-input !w-auto" value={f.slot} aria-label="Position"
                    onChange={(e) => setField(i, { slot: e.target.value as SlotId })}>
                    <option value="title">Big title</option>
                    <option value="subtitle">Subtitle</option>
                    <option value="details">Details row</option>
                  </select>
                  <select className="field-input !w-auto" value={f.type} aria-label="Input type"
                    onChange={(e) => setField(i, {
                      type: e.target.value as FieldDef['type'],
                      options: e.target.value === 'select' ? (f.options ?? ['Option 1']) : undefined,
                    })}>
                    <option value="text">Text</option>
                    <option value="select">Dropdown</option>
                    <option value="number">Number</option>
                    <option value="date">Date</option>
                  </select>
                  <label className="flex items-center gap-1">
                    <input type="checkbox" checked={f.required ?? false}
                      onChange={(e) => setField(i, { required: e.target.checked })} />
                    Required
                  </label>
                </div>
                {f.type === 'select' && (
                  <input className="field-input mt-2" aria-label="Dropdown options"
                    placeholder="Options, comma separated"
                    value={(f.options ?? []).join(', ')}
                    onChange={(e) => setField(i, {
                      options: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                    })} />
                )}
              </div>
            ))}
          </div>

          <button type="button" className="btn-ghost mt-3" onClick={addField}>
            Add a field
          </button>
        </section>

        <section className="panel p-5 sm:p-6">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">Save</h2>
              <p className="panel-sub">Stored in this browser only — ready on your template shelf.</p>
            </div>
          </div>
          <input className="field-input mb-3" aria-label="Template name" value={meta.name}
            onChange={(e) => setMeta((m) => ({ ...m, name: e.target.value }))} />
          <button type="button" className="btn-ink w-full" disabled={!validation.success}
            onClick={() => onSave(meta)}>
            Save template
          </button>
          {!validation.success && (
            <p className="alert alert-warn mt-3">
              {validation.error.issues[0]?.message ?? 'Fix the highlighted fields to save.'}
            </p>
          )}
        </section>
      </div>

      <div className="min-w-0 lg:sticky lg:top-24">
        <p className="field-label">Preview — updates as you edit</p>
        {layout && validation.success ? (
          <Preview>
            <layout.Component brand={meta.brand} fields={meta.fields} values={sample} />
          </Preview>
        ) : (
          <p className="helper">The preview returns once the template is valid.</p>
        )}
      </div>
    </div>
  )
}
