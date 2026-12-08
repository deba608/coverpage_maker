'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'

const SEEN_KEY = 'coverpage:guide-seen-v2'
const steps = [
  { selector: '[aria-label="Templates"] select', title: 'Choose a template', text: 'Choose a cover page design here. Your preview updates when you select one.' },
  { selector: '[aria-label="Your details"]', title: 'Enter your details', text: 'Fill in your information here. Fields marked with an asterisk are required to download your PDF.' },
  { selector: '[data-editor-mode] [data-line-text], [data-editor-mode] [data-element], [data-editor-mode] [data-textbox], [data-editor-mode] [data-attachment], [data-editor-mode] [data-nudge="logo-move"]', title: 'Single-click to select and move', text: 'Click or tap an item to select it, then drag it to a new position. Hold Shift while dragging to move horizontally or vertically. Use the four-arrow handle to move a new text box.' },
  { selector: '[data-editor-mode] [data-line-text], [data-editor-mode] [data-element], [data-editor-mode] [data-textbox]', title: 'Double-click to edit text', text: 'Double-click or double-tap the text you want to change and start typing. Use the text formatting toolbar above the preview to adjust the selected text.' },
  { selector: '[aria-label="Edit history"]', title: 'Undo and redo', text: 'Use these buttons to undo, redo or reset styling to the template defaults.' },
  { selector: '[aria-label="Fields and photos"]', title: 'Add and remove content', text: 'Add a photo, text box or field with these tools. Select the delete field tool, then click the field to remove it.' },
  { selector: '[aria-label="Text formatting"]', title: 'Format text', text: 'Select text in the preview, then change its font, size, style, colors, alignment or spacing here.' },
  { selector: '[aria-label="Align to page"]', title: 'Align to page', text: 'Select one item, then use these options to place it at the left, center, right, top, middle or bottom of the page.' },
  { selector: '[aria-label="Selection tools"]', title: 'Select multiple items', text: 'Turn on Box select and drag a rectangle over items to select them. You can then drag the selection together.' },
  { selector: '[aria-label="Rulers"]', title: 'Rulers and guides', text: 'Turn on rulers and drag from an edge to add a guide. Double-click a guide to remove it.' },
  { selector: '[aria-label="Preview mode"]', title: 'Page settings', text: 'Choose Page to adjust your border, margins, colors and page font. Choose Edit to return to the editor.' },
  { selector: '[data-guide-download]', title: 'Download your PDF', text: 'When your required details are complete, download your finished cover page here.' },
] as const

type Bounds = { top: number; left: number; width: number; height: number }

export function EditorGuide() {
  const [step, setStep] = useState(-1)
  const [bounds, setBounds] = useState<Bounds | null>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    try {
      if (!localStorage.getItem(SEEN_KEY)) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setStep(0)
      }
    } catch { /* The guide remains available from the button. */ }
  }, [])

  useLayoutEffect(() => {
    if (step < 0) return
    const target = document.querySelector<HTMLElement>(steps[step].selector)
    if (!target) return
    target.scrollIntoView?.({ block: 'center', inline: 'nearest', behavior: 'instant' })
    const update = () => {
      const rect = target.getBoundingClientRect()
      setBounds({ top: rect.top, left: rect.left, width: rect.width, height: rect.height })
    }
    update()
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => { window.removeEventListener('resize', update); window.removeEventListener('scroll', update, true) }
  }, [step])

  function finish() {
    try { localStorage.setItem(SEEN_KEY, '1') } catch { /* Optional preference. */ }
    setStep(-1)
    setBounds(null)
    buttonRef.current?.focus({ preventScroll: true })
  }

  function go(direction: -1 | 1) {
    let next = step + direction
    while (next >= 0 && next < steps.length && !document.querySelector(steps[next].selector)) next += direction
    if (next >= steps.length) finish()
    else if (next >= 0) { setBounds(null); setStep(next) }
  }

  useEffect(() => {
    if (step < 0) return
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') finish() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [step])

  const width = typeof window === 'undefined' ? 360 : Math.min(360, window.innerWidth - 24)
  const left = bounds && typeof window !== 'undefined' ? Math.max(12, Math.min(bounds.left, window.innerWidth - width - 12)) : 12
  const top = bounds && typeof window !== 'undefined'
    ? (bounds.top + bounds.height + 210 < window.innerHeight ? bounds.top + bounds.height + 12 : Math.max(12, bounds.top - 220))
    : 12

  return <>
    <button ref={buttonRef} type="button" onClick={() => { setBounds(null); setStep(0) }} className="btn-ghost !px-2.5 !py-1 !text-xs">
      <span aria-hidden="true" className="mr-1 inline-flex size-4 items-center justify-center rounded-full border border-current text-[10px] font-semibold">?</span>How to use
    </button>
    {step >= 0 && <>
      {bounds && <div aria-hidden="true" className="pointer-events-none fixed z-[90] rounded-md border-2 border-blue-500" style={{ top: bounds.top - 5, left: bounds.left - 5, width: bounds.width + 10, height: bounds.height + 10, boxShadow: '0 0 0 9999px rgba(15,23,42,.58)' }} />}
      <div role="dialog" aria-modal="false" aria-labelledby="tour-title" aria-describedby="tour-description" className="editor-tour-card fixed z-[100] rounded-xl border border-rule bg-sheet p-4 text-ink shadow-2xl" style={{ top, left, width, maxHeight: 'calc(100vh - 24px)', overflowY: 'auto' }}>
        <div className="flex items-start justify-between gap-3"><p className="text-[10px] font-semibold uppercase tracking-wider text-pencil">Quick tour · {step + 1} of {steps.length}</p><button type="button" aria-label="Close guide" onClick={finish} className="-mt-1 rounded px-1 text-xl leading-none text-pencil hover:bg-rule/30">×</button></div>
        <h2 id="tour-title" className="mt-2 text-base font-semibold">{steps[step].title}</h2>
        <p id="tour-description" className="mt-1 text-sm leading-relaxed text-pencil">{steps[step].text}</p>
        <div className="mt-4 flex items-center gap-2"><button type="button" onClick={finish} className="text-xs text-pencil underline">Skip tour</button><div className="ml-auto flex gap-2">{step > 0 && <button type="button" onClick={() => go(-1)} className="btn-ghost !px-3 !py-1.5 !text-xs">Back</button>}<button type="button" onClick={() => go(1)} className="btn-ink !px-3 !py-1.5 !text-xs">{step === steps.length - 1 ? 'Finish' : 'Next'}</button></div></div>
      </div>
    </>}
  </>
}
