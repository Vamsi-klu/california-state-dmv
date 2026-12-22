import type { Question } from '../src/data'
import { choicesFor } from '../src/lib/engine'

export interface Step { id: string; clicks: string[]; slide?: number; lock?: string }

/** What to press for each question, worked out from the question bank. */
export const plan = (q: Question, ok: boolean): Step => {
  switch (q.kind) {
    case 'mc': return { id: q.id, clicks: [choicesFor(q).find((c) => c.ok === ok)!.text] }
    case 'verdict': return { id: q.id, clicks: [q.legal === ok ? 'Legal' : 'Not legal'] }
    case 'dial': return { id: q.id, clicks: [], slide: ok ? q.answer : q.alts[0], lock: 'Lock in' }
    case 'order': return { id: q.id, clicks: ok ? q.steps : [...q.steps].reverse(), lock: 'Check my order' }
    case 'wheels': return { id: q.id, clicks: [], slide: (q.answer === 'right') === ok ? 1 : -1, lock: 'Park with wheels' }
    case 'pick': { const v = q.options[ok ? 0 : 1]; return { id: q.id, clicks: [`@${'id' in v ? v.id : ''}`] } }
    case 'tap': {
      const s = q.scene
      const ids: string[] = s.k === 'truck' ? ['seen', 'left'] : s.k === 'curbs' ? ['white', 'red'] : s.k === 'bus' ? [] : s.order
      return { id: q.id, clicks: [`#${ok ? q.answer : ids.find((i) => i !== q.answer)}`] }
    }
  }
}

/** Runs inside the page. Presses real controls, and reports any that are missing, covered or too wide for the screen. */
export const drive = async ({ steps, ok }: { steps: Step[]; ok: boolean }): Promise<{ done: number; problems: string[] }> => {
  const problems: string[] = []
  const frame = () => new Promise((r) => requestAnimationFrame(r))
  const until = async <T,>(what: string, f: () => T | null | undefined | false): Promise<T> => {
    const t0 = performance.now()
    for (;;) { const v = f(); if (v) return v; if (performance.now() - t0 > 8000) throw new Error(`never saw ${what}`); await frame() }
  }
  const press = (el: Element, name: string) => {
    el.scrollIntoView({ block: 'center', behavior: 'instant' })
    const r = (el.querySelector('.ring') ?? el).getBoundingClientRect()
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    if (!hit || !el.contains(hit)) problems.push(`${name} is covered by ${hit?.className || hit?.tagName}`)
    ;(hit && el.contains(hit) ? hit : el).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
  }
  /* New cards let taps pass through for a moment, against double taps. That has its own test. Here it would only cost time, in hundreds of questions. Real clicks after this wait for it again. */
  const noWait = document.head.appendChild(Object.assign(document.createElement('style'), { textContent: '.fresh { pointer-events: auto !important }' }))
  let done = 0
  for (const s of steps) {
    const card = await until(s.id, () => document.querySelector(`[data-q="${s.id}"]`))
    const button = (text: string, starts = false) => [...card.querySelectorAll('button')].find((b) => { const t = (b.classList.contains('step') ? b.textContent!.replace(/^\d/, '') : b.textContent!).trim(); return starts ? t.startsWith(text) : t === text })
    if (s.slide !== undefined) {
      const input = card.querySelector<HTMLInputElement>('input[type=range]')!
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, String(s.slide))
      input.dispatchEvent(new Event('input', { bubbles: true }))
      await frame()
    }
    for (const c of s.clicks) {
      const el = c.startsWith('#') ? card.querySelector(`[data-target="${c.slice(1)}"]`) : c.startsWith('@') ? card.querySelector(`[data-option="${c.slice(1)}"]`) : button(c)
      if (!el) throw new Error(`${s.id} has no "${c}"`)
      press(el, `${s.id} "${c}"`)
      await frame()
    }
    if (s.lock) press(await until(`${s.id} "${s.lock}"`, () => { const b = button(s.lock!, true); return b && !b.disabled && b }), `${s.id} "${s.lock}"`)
    const box = await until(`${s.id} feedback`, () => document.querySelector('.feedback'))
    if (!box.classList.contains(ok ? 'ok' : 'miss')) problems.push(`${s.id} was marked the wrong way`)
    if (document.documentElement.scrollWidth > innerWidth) problems.push(`${s.id} is too wide`)
    for (const el of card.querySelectorAll('h1, button, .art')) { const r = el.getBoundingClientRect(); if (r.left < -1 || r.right > innerWidth + 1) problems.push(`${s.id} ${el.tagName} runs off the side`) }
    press(box.querySelector('.go')!, `${s.id} Next`)
    done++
    await until(`the end of ${s.id}`, () => !document.querySelector(`[data-q="${s.id}"]`))
  }
  noWait.remove()
  return { done, problems }
}

export const driveExam = async (picks: { id: string; text: string }[]) => {
  const until = async <T,>(what: string, f: () => T | null | undefined | false): Promise<T> => {
    const t0 = performance.now()
    for (;;) { const v = f(); if (v) return v; if (performance.now() - t0 > 8000) throw new Error(`never saw ${what}`); await new Promise((r) => requestAnimationFrame(r)) }
  }
  for (const p of picks) {
    const form = await until(p.id, () => document.querySelector(`form[data-q="${p.id}"]`))
    ;[...form.querySelectorAll('label')].find((l) => l.textContent === p.text)!.click()
    ;(await until(`${p.id} next`, () => form.querySelector<HTMLButtonElement>('.go:not(:disabled)'))).click()
    await until(`the end of ${p.id}`, () => !document.querySelector(`[data-q="${p.id}"]`))
  }
}
