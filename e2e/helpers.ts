import { randomUUID } from 'node:crypto'
import type { ConsoleMessage, Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { BANK } from '../bank/index.ts'
import { QUESTION } from '../src/data'
import type { Question } from '../src/data'
import { indexBank } from '../src/lib/bank'
import { choicesFor, visualText } from '../src/lib/engine'
import type { State } from '../src/lib/engine'
import { APP } from '../src/lib/version'

/** The questions from the 20 practice tests. */
export const bank = indexBank(BANK)
export const currentQuestion = async (page: Page): Promise<Question> => { const id = (await page.locator('[data-q]').getAttribute('data-q'))!; return QUESTION.get(id) ?? bank.question.get(id)!.q }

/** Where the right answer stands among three choices, counted from 0. Undefined for other kinds of questions. */
export const placeOfRight = async (page: Page): Promise<number | undefined> => {
  const q = await currentQuestion(page)
  if (q.kind !== 'mc') return undefined
  const at = (await page.locator(`[data-q="${q.id}"] .plate`).allTextContents()).indexOf(q.a[0])
  expect(at, q.id).toBeGreaterThanOrEqual(0)
  return at
}

/** Answers the question on screen the way a person would, right or wrong on purpose. */
export const answerQuestion = async (page: Page, ok: boolean) => {
  const q = await currentQuestion(page)
  const card = page.locator(`[data-q="${q.id}"]`)
  switch (q.kind) {
    case 'mc': { const c = choicesFor(q).find((x) => x.ok === ok)!; await card.getByRole('button', { name: c.text, exact: true }).click(); break }
    case 'verdict': await card.getByRole('button', { name: q.legal === ok ? 'Legal' : 'Not legal', exact: true }).click(); break
    case 'dial': await card.getByRole('slider').fill(String(ok ? q.answer : q.alts[0])); await card.getByRole('button', { name: /^Lock in/ }).click(); break
    case 'order':
      for (const s of ok ? q.steps : [...q.steps].reverse()) await card.getByRole('button', { name: s }).click()
      await card.getByRole('button', { name: 'Check my order' }).click(); break
    case 'tap': {
      const ids = await card.locator('[data-target]').evaluateAll((els) => els.map((e) => e.getAttribute('data-target')!))
      await card.locator(`[data-target="${ok ? q.answer : ids.find((i) => i !== q.answer)}"]`).click(); break
    }
    case 'wheels': {
      const slider = card.getByRole('slider')
      await slider.focus(); await slider.press((q.answer === 'right') === ok ? 'ArrowRight' : 'ArrowLeft')
      await card.getByRole('button', { name: /^Park with wheels/ }).click(); break
    }
    case 'pick': await card.getByRole('button', { name: visualText(q.options[ok ? 0 : 1]), exact: true }).click(); break
  }
  await expect(page.locator('.feedback')).toHaveClass(ok ? /ok/ : /miss/)
  return q
}

/** Reads the four study cards on screen. */
export const readCards = async (page: Page, n = 4) => {
  for (let i = 1; i < n; i++) {
    const title = await page.locator('.teach h1').textContent()
    await page.getByRole('button', { name: 'Next rule' }).click()
    await expect(page.locator('.teach h1')).not.toHaveText(title!)
  }
  await page.getByRole('button', { name: 'Test me on these' }).click()
}
export const answerFour = async (page: Page, right: (i: number) => boolean) => {
  const missed: string[] = []
  for (let i = 0; i < 4; i++) {
    const q = await answerQuestion(page, right(i))
    if (!right(i)) missed.push(q.concept)
    await page.locator('.feedback .go').click()
    await expect(page.locator(`[data-q="${q.id}"]`)).toHaveCount(0)
  }
  return missed
}
export const at = (iso: string) => new Date(`${iso}T18:00:00-08:00`)

export const PASSWORD = 'orange tractor seventeen'
export const newName = () => `t${randomUUID().slice(0, 12)}`

/** Each test visits from its own address, so the sign-up limit does not mix them up. Only the local server listens to this. */
export const ownAddress = (page: Page) => page.context().setExtraHTTPHeaders({ 'x-test-ip': randomUUID() })

/** Makes an account without going through the form, with this progress in it. */
export const signIn = async (page: Page, state?: object) => {
  await ownAddress(page)
  const base = test.info().project.use.baseURL!
  const username = newName()
  const r = await page.context().request.post(`${base}/api/signup`, { data: { username, password: PASSWORD, state }, headers: { origin: base } })
  expect(r.status(), await r.text()).toBe(201)
  return username
}
/** Progress as this browser has it now. */
export const saved = (page: Page): Promise<State> => page.evaluate((app) => { const { id } = JSON.parse(localStorage.getItem('trip:who')!); return JSON.parse(localStorage.getItem(`trip:${id}:state:${app}`)!) }, APP)
/**
 * What the browser complains about. Two saves can cross around a reload. Then the server answers 409 and the app puts both together,
 * see "two saves that cross, as around a reload, are put together". The browser notes that as an error, but it is none.
 */
const crossed = (m: ConsoleMessage) => m.text().includes('409 (Conflict)') && m.location().url.endsWith('/api/sync')
export const problems = (page: Page) => { const l: string[] = []; page.on('pageerror', (e) => l.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !crossed(m)) l.push(m.text()) }); return l }
