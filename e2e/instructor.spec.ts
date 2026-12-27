import { expect, test } from '@playwright/test'
import type { Browser, Page } from '@playwright/test'
import { sentences } from '../src/lib/points'
import { BANK } from '../bank/index.ts'
import { QUESTIONS } from '../src/data'
import type { Question } from '../src/data'
import { freshState } from '../src/lib/engine'
import { APP } from '../src/lib/version'
import { PASSWORD, answerQuestion, bank, ownAddress, placeOfRight, problems, saved, signIn } from './helpers'
import { drive, plan } from './sweep'

const ALL = new Map<string, Question>([...QUESTIONS, ...BANK.facts.flatMap((f) => f.questions)].map((q) => [q.id, q]))
const met = () => ({ ...freshState(), met: true })

/** Whatever the instructor asks next, answered right or wrong on purpose. */
const answerNext = async (page: Page, ok: boolean): Promise<string> => {
  await page.locator('[data-q], .teach').first().waitFor()
  const look = page.getByRole('button', { name: 'Got it, test me' })
  if (await look.isVisible()) await look.click()
  const id = (await page.locator('[data-q]').getAttribute('data-q'))!
  const r = await page.evaluate(drive, { steps: [plan(ALL.get(id)!, ok)], ok })
  expect(r.problems).toEqual([])
  return id
}
/** Answers the next question right, and stays on its explanation. It passes over rules that were shown right before, because nobody can have guessed those. */
const stay = async (page: Page): Promise<string> => {
  for (;;) {
    await page.locator('[data-q], .teach').first().waitFor()
    if (!(await page.getByRole('button', { name: 'Got it, test me' }).isVisible())) break
    await answerNext(page, true)
  }
  const id = (await page.locator('[data-q]').getAttribute('data-q'))!, q = plan(ALL.get(id)!, true)
  await page.evaluate(({ s }) => {
    const card = document.querySelector(`[data-q="${s.id}"]`)!
    const by = (t: string) => [...card.querySelectorAll('button')].find((b) => b.textContent!.trim().startsWith(t))!
    if (s.slide !== undefined) { const i = card.querySelector<HTMLInputElement>('input[type=range]')!; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(i, String(s.slide)); i.dispatchEvent(new Event('input', { bubbles: true })) }
    for (const c of s.clicks) (c.startsWith('#') ? card.querySelector(`[data-target="${c.slice(1)}"]`)! : c.startsWith('@') ? card.querySelector(`[data-option="${c.slice(1)}"]`)! : by(c)).dispatchEvent(new MouseEvent('click', { bubbles: true }))
  }, { s: q })
  if (q.lock) await page.getByRole('button', { name: new RegExp(`^${q.lock}`) }).click()
  await expect(page.locator('.feedback.ok')).toBeVisible()
  return id
}
const leg = async (page: Page, right: (i: number) => boolean) => { const ids: string[] = []; for (let i = 0; i < 10; i++) ids.push(await answerNext(page, right(i))); return ids }
/** Every stored answer, as rows by column name. */
const rows = async (page: Page): Promise<Record<string, string>[]> => {
  const r = await page.context().request.get(`${test.info().project.use.baseURL}/api/signals`)
  expect(r.status()).toBe(200)
  const lines = (await r.text()).trim().split('\r\n').map((l) => [...l.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => m[1]?.replace(/""/g, '"') ?? m[2]))
  return lines.slice(1).map((l) => Object.fromEntries(l.map((v, i) => [lines[0][i], v])))
}

/** The same account in another browser. */
const secondDevice = async (browser: Browser, name: string): Promise<Page> => {
  const context = await browser.newContext(test.info().project.use), page = await context.newPage()
  await ownAddress(page)
  const base = test.info().project.use.baseURL!
  expect((await context.request.post(`${base}/api/login`, { data: { username: name, password: PASSWORD }, headers: { origin: base, 'x-app': String(APP) } })).status()).toBe(200)
  return page
}

test('a first drive: meet the instructor, answer, rest, get a forecast', async ({ page }) => {
  const errors = problems(page)
  await signIn(page)
  await page.goto('/')
  await expect(page.getByText('0 of 20')).toBeVisible()
  await page.getByRole('button', { name: 'Meet your instructor' }).click()
  await expect(page.getByRole('heading', { name: 'Meet your instructor' })).toBeVisible()
  await page.getByRole('button', { name: 'Start driving' }).click()
  const first = await leg(page, (i) => i % 4 !== 1)
  /* Nothing comes back at once, and it is not the same question all the time. */
  for (let i = 1; i < first.length; i++) expect(first[i]).not.toBe(first[i - 1])
  expect(new Set(first).size).toBeGreaterThan(7)
  await expect(page.getByRole('heading', { level: 1, name: '7 of 10 right' })).toBeVisible()
  /* The same early guess as on the dashboard, and nothing to compare it with yet. */
  await expect(page.locator('.rest')).toContainText(/Early guess: \D*\d+% to pass in a week\. 10 more answers make it solid\./)
  await expect(page.locator('.rest')).not.toContainText('since the last stop')
  await page.getByRole('button', { name: 'Keep driving' }).click()
  await leg(page, () => true)
  await expect(page.getByText(/chance to pass in a week is about/)).toBeVisible()
  await page.getByRole('button', { name: 'Stop here' }).click()
  await expect(page.locator('.seat-odds strong')).toHaveText(/^\d+%$/)
  const s = await saved(page)
  expect(Object.keys(s.bank ?? {}).length + Object.keys(s.concepts).length).toBeGreaterThan(12)
  expect(errors).toEqual([])
})

test('the right answer moves around on a drive, and stands somewhere else again on the next one', async ({ page }) => {
  test.slow()
  await signIn(page, met())
  await page.goto('/#/drive')
  /** The place of the right answer for each question of a drive with one rest stop. */
  const ride = async () => {
    const places: (number | undefined)[] = []
    for (let i = 0; i < 20; i++) {
      if (i === 10) await page.getByRole('button', { name: 'Keep driving' }).click()
      await page.locator('[data-q], .teach').first().waitFor()
      const look = page.getByRole('button', { name: 'Got it, test me' })
      if (await look.isVisible()) await look.click()
      places.push(await placeOfRight(page))
      await answerNext(page, true)
    }
    await page.getByRole('button', { name: 'Stop here' }).click()
    return places
  }
  const one = await ride(), seen = one.filter((p) => p !== undefined)
  expect(seen.length).toBeGreaterThan(5)
  expect(new Set(seen).size, `places ${one.join(' ')}`).toBeGreaterThan(1)
  await page.goto('/#/drive')
  const two = await ride()
  expect(two.some((p, i) => p !== undefined && one[i] !== undefined && p !== one[i]), `places ${one.join(' ')} and ${two.join(' ')}`).toBe(true)
})

test('every answer is stored with what was noticed and what the models expected', async ({ page }) => {
  await signIn(page, met())
  await page.goto('/#/drive')
  for (let i = 0; i < 3; i++) await answerNext(page, i !== 1)
  await expect.poll(async () => (await rows(page)).filter((r) => r.dwell_ms).length).toBe(3)
  const all = await rows(page)
  for (const r of all) {
    for (const k of ['ms', 'first_ms', 'p', 'known_before', 'known_after', 'move', 'reward', 'hour', 'screen']) expect(r[k], k).not.toBe('')
    expect(Number(r.p)).toBeGreaterThan(0)
    expect(Number(r.ms)).toBeGreaterThan(0)
  }
  expect(all.map((r) => r.ok)).toEqual(['true', 'false', 'true'])
})

test('shows what it noticed, and believes "I guessed"', async ({ page }) => {
  await signIn(page, met())
  await page.goto('/#/drive')
  await stay(page)
  const now = async () => Number((await page.locator('.shift b').nth(1).textContent())!.replace('%', ''))
  expect(await now()).toBeGreaterThan(40)
  await page.getByText('What your instructor noticed').click()
  await expect(page.getByRole('heading', { name: 'What the models expected' })).toBeVisible()
  await expect(page.getByText('Neural network')).toBeVisible()
  await page.getByRole('button', { name: 'I guessed' }).click()
  await expect(page.getByText('It will come back sooner')).toBeVisible()
  await page.locator('.feedback .go').click()
  await expect.poll(async () => (await rows(page)).some((r) => r.guessed === 'true')).toBe(true)
})

test('"I guessed" does nothing when everything was erased on another device a moment before', async ({ page, browser }) => {
  const errors = problems(page), base = test.info().project.use.baseURL!
  const name = await signIn(page, met())
  await page.goto('/#/drive')
  const id = await stay(page)
  await expect.poll(async () => (await rows(page)).length).toBeGreaterThan(0)
  const p2 = await secondDevice(browser, name)
  expect((await p2.context().request.post(`${base}/api/forget`, { data: {}, headers: { origin: base } })).ok()).toBe(true)
  await p2.context().close()
  /* This device hears of it. */
  const heard = page.waitForResponse((r) => r.url().endsWith('/api/learn'))
  await page.evaluate(() => dispatchEvent(new Event('online')))
  await heard
  await page.getByRole('button', { name: 'I guessed' }).click()
  await expect(page.locator('.feedback.ok')).toBeVisible()
  await expect(page.getByText('It will come back sooner')).toHaveCount(0)
  await page.locator('.feedback .go').click()
  await expect(page.locator(`[data-q="${id}"]`)).toHaveCount(0)
  await answerNext(page, true)
  expect(errors).toEqual([])
})

test('goes on after a reload, and on a second device', async ({ page, browser }) => {
  const name = await signIn(page, met())
  await page.goto('/#/drive')
  await leg(page, (i) => i > 2)
  await page.getByRole('button', { name: 'Keep driving' }).click()
  await leg(page, (i) => i > 1)
  await page.getByRole('button', { name: 'Stop here' }).click()
  const odds = await page.locator('.seat-odds strong').textContent()
  expect(odds).toMatch(/%$/)
  await expect.poll(async () => (await rows(page)).length).toBe(20)
  await page.reload()
  await expect(page.locator('.seat-odds strong')).toHaveText(/%$/)

  const p2 = await secondDevice(browser, name)
  await p2.goto('/')
  await expect(p2.locator('.seat-odds strong')).toHaveText(/%$/)
  await p2.goto('/#/drive')
  await answerNext(p2, true)
  await expect.poll(async () => (await rows(page)).length).toBe(21)
  await p2.context().close()
})

test('the dashboard on a second device follows along by itself', async ({ page, browser }) => {
  const p2 = await secondDevice(browser, await signIn(page, met()))
  await p2.goto('/#/dashboard')
  await expect(p2.getByRole('heading', { name: 'No forecast yet' })).toBeVisible()
  await page.goto('/#/drive')
  for (let i = 0; i < 3; i++) await answerNext(page, i > 0)
  await expect(p2.getByText('early guess from 3 answers')).toBeVisible({ timeout: 30_000 })
  await p2.context().close()
})

test('learns from the plan and topic practice too', async ({ page }) => {
  await signIn(page, met())
  await page.goto('/')
  await page.getByRole('button', { name: 'Start day 1' }).click()
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Next rule' }).click()
  await page.getByRole('button', { name: 'Test me on these' }).click()
  for (let i = 0; i < 4; i++) await answerNext(page, true)
  await page.getByRole('button', { name: 'Save and stop here' }).click()
  await expect(page.getByText('4 of 20')).toBeVisible()
  await page.goto('/#/topics/lights')
  await page.getByRole('button', { name: /^Practice \d+$/ }).first().click()
  await answerQuestion(page, true)
  await expect.poll(async () => (await rows(page)).map((r) => r.place)).toEqual(['study', 'study', 'study', 'study', 'topics'])
})

test('a miss on a drive lands in the notebook and can be practiced from there', async ({ page }) => {
  await signIn(page, met())
  await page.goto('/#/drive')
  const ids: string[] = []
  for (let i = 0; i < 4; i++) ids.push(await answerNext(page, false))
  const facts = ids.flatMap((id) => bank.question.get(id)?.fact ?? [])
  expect(facts.length).toBeGreaterThan(1)
  await page.goto('/')
  await expect(page.getByText('4 things to fix')).toBeVisible()
  await page.getByRole('link', { name: /Mistakes notebook/ }).click()
  for (const f of facts) for (const point of sentences(f.say)) await expect(page.locator('.fact-rows').getByText(point, { exact: true }).first()).toBeVisible()
  await page.getByRole('button', { name: 'Practice these' }).click()
  const next = await answerNext(page, true)
  expect(facts.map((f) => f.id)).toContain(bank.question.get(next)!.fact.id)
})

test('pausing keeps only right and wrong, and erasing empties everything', async ({ page }) => {
  await signIn(page, met())
  await page.goto('/#/dashboard')
  await page.getByRole('button', { name: /pause/i }).click()
  await expect.poll(async () => (await saved(page)).signals).toBe('off')
  await page.goto('/#/drive')
  for (let i = 0; i < 2; i++) await answerNext(page, true)
  await expect.poll(async () => (await rows(page)).length).toBe(2)
  for (const r of await rows(page)) { expect(r.ok).toBe('true'); for (const k of ['ms', 'dwell_ms', 'first_ms', 'input', 'screen']) expect(r[k], k).toBe('') }
  await page.goto('/#/dashboard')
  await page.getByRole('button', { name: /erase/i }).first().click()
  await page.getByRole('button', { name: /yes|erase/i }).last().click()
  await expect.poll(async () => (await rows(page)).length).toBe(0)
  await page.goto('/')
  await expect(page.getByText('0 of 20')).toBeVisible()
})
