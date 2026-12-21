import { expect, test } from '@playwright/test'
import { EXAM_LEN, choicesFor, freshState, record, startSession } from '../src/lib/engine'
import type { DayNo, State } from '../src/lib/engine'
import { QUESTION, QUESTIONS, RULES } from '../src/data'
import { answerQuestion, at, currentQuestion, playDay } from './helpers'
import type { Page } from '@playwright/test'
import { drive, driveExam, plan } from './sweep'

const seed = async (page: Page, s: State) => page.addInitScript((v) => { if (!localStorage.getItem('dmv-road-trip')) localStorage.setItem('dmv-road-trip', v) }, JSON.stringify(s))
const problems = (page: Page) => { const l: string[] = []; page.on('pageerror', (e) => l.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') l.push(m.text()) }); return l }

test('day 1, then tomorrow teaches the mistakes and opens day 2', async ({ page }) => {
  const errors = problems(page)
  await page.clock.install({ time: at('2026-12-22') })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Signs and signals' })).toBeVisible()
  await page.getByRole('button', { name: 'Start day 1' }).click()
  const missed = await playDay(page, (i) => i % 5 !== 0)
  expect(missed).toHaveLength(4)
  await expect(page.getByText(/12 of 16\. The 4 you missed will open your next lesson/)).toBeVisible()
  await page.getByRole('button', { name: 'Back to the route' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Day 1 is done' })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Start day/ })).toHaveCount(0)

  await page.clock.setFixedTime(at('2026-12-23'))
  await page.reload()
  await page.getByRole('button', { name: 'Fix 4 mistakes, then drive' }).click()
  const taught: string[] = []
  for (let i = 0; i < 4; i++) {
    await page.getByRole('button', { name: 'Got it, test me' }).click()
    taught.push((await answerQuestion(page, true)).concept)
    await page.locator('.feedback .go').click()
  }
  expect(taught.sort()).toEqual([...missed].sort())
  await expect(page.getByRole('heading', { name: 'All fixed' })).toBeVisible()
  await page.getByRole('button', { name: 'Start day 2' }).click()
  expect((await currentQuestion(page)).concept).toMatch(/^l-/)
  expect(errors).toEqual([])
})

test('stopping at a rest stop and reloading keeps your place', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Start day 1' }).click()
  for (let i = 0; i < 4; i++) { await answerQuestion(page, true); await page.locator('.feedback .go').click() }
  await expect(page.getByRole('heading', { name: '4 down, 12 to go' })).toBeVisible()
  await page.getByRole('button', { name: 'Save and stop here' }).click()
  await page.reload()
  await expect(page.getByText('Question 5 of 16, right where you left it')).toBeVisible()
  await page.getByRole('button', { name: 'Keep driving' }).click()
  const q = await answerQuestion(page, false)
  await page.reload()
  expect((await currentQuestion(page)).id).toBe(q.id)
  await expect(page.locator('.feedback')).toHaveClass(/miss/)
  await page.goBack()
})

test('a rule missed twice in a lesson comes back at the end', async ({ page }) => {
  await page.clock.install({ time: at('2026-12-23') })
  await seed(page, record({ ...freshState(), days: { 1: { on: '2026-12-22', right: 15, total: 16, missed: [] } } }, 's-stop-1', false, '2026-12-22', 'quiz'))
  await page.goto('/')
  await page.getByRole('button', { name: 'Fix 1 mistake, then drive' }).click()
  await page.getByRole('button', { name: 'Got it, test me' }).click()
  const a = await answerQuestion(page, false)
  expect(a.id).not.toBe('s-stop-1')
  await page.locator('.feedback .go').click()
  await page.getByRole('button', { name: 'Got it, test me' }).click()
  const b = await answerQuestion(page, true)
  expect(b.id).not.toBe(a.id)
  await page.locator('.feedback .go').click()
  await expect(page.getByRole('heading', { name: 'All fixed' })).toBeVisible()
})

/** Real clicks for the first three questions, then the same presses from inside the page. */
const exam = async (page: Page, wrong: number) => {
  const items: string[] = await page.evaluate(() => JSON.parse(localStorage.getItem('dmv-road-trip')!).session.items)
  expect(items).toHaveLength(EXAM_LEN)
  const picks = items.map((id, i) => ({ id, text: choicesFor(QUESTION.get(id)!).find((c) => c.ok === i >= wrong)!.text }))
  for (let i = 0; i < 3; i++) {
    await expect(page.getByText(`Question ${i + 1} of ${EXAM_LEN}`)).toBeVisible()
    await page.getByRole('radio', { name: picks[i].text, exact: true }).check()
    await page.locator('form .go').click()
  }
  await page.evaluate(driveExam, picks.slice(3))
}
test('day 7 is the exam, passes at 29 of 36, and finishes the trip', async ({ page }) => {
  await page.clock.install({ time: at('2026-12-28') })
  await seed(page, { ...freshState(), days: Object.fromEntries(([1, 2, 3, 4, 5, 6] as DayNo[]).map((d) => [d, { on: `2026-12-2${d + 1}`, right: 16, total: 16, missed: [] }])) })
  await page.goto('/')
  await page.getByRole('button', { name: 'Start day 7' }).click()
  await exam(page, 7)
  await expect(page.getByRole('heading', { level: 1, name: 'You passed' })).toBeVisible()
  await expect(page.getByText(/^29 of 36/)).toBeVisible()
  await page.getByRole('button', { name: 'Back to the route' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'You drove the whole route' })).toBeVisible()
})
test('the answer stays in view while the cars drive off', async ({ page }) => {
  await seed(page, startSession(freshState(), 'day', ['y-fourway-1', 'p-hill-1'], 1))
  await page.goto('/#/quiz')
  for (let i = 0; i < 2; i++) {
    await answerQuestion(page, i === 0)
    await page.waitForTimeout(700)
    const gap = await page.evaluate(() => {
      const pic = document.querySelector('.art-scene')!.getBoundingClientRect(), box = document.querySelector('.feedback')!.getBoundingClientRect()
      return { top: pic.top, over: pic.bottom - box.top, next: document.querySelector('.feedback .go')!.getBoundingClientRect().bottom - innerHeight }
    })
    expect(gap.top).toBeGreaterThanOrEqual(0)
    expect(gap.over).toBeLessThanOrEqual(0)
    expect(gap.next).toBeLessThanOrEqual(0)
    await page.locator('.feedback .go').click()
  }
})
test('the practice exam fails at 28 of 36 and sends mistakes to the notebook', async ({ page }) => {
  await page.goto('/#/exam')
  await page.getByRole('button', { name: 'Start the exam' }).click()
  await exam(page, 8)
  await expect(page.getByRole('heading', { level: 1, name: 'Not a pass yet' })).toBeVisible()
  await page.goto('/#/notebook')
  await expect(page.locator('section').first().locator('details')).toHaveCount(8)
  await page.getByRole('button', { name: 'Fix them now' }).click()
  await expect(page.getByRole('button', { name: 'Got it, test me' })).toBeVisible()
})

/* Every question in the bank, answered right and wrong in the real page, in parts that run side by side. */
for (const ok of [true, false]) for (const part of [0, 1]) {
  test(`every question works when answered ${ok ? 'right' : 'wrong'}, part ${part + 1}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const errors = problems(page)
    const mine = QUESTIONS.filter((_, i) => i % 2 === part)
    const s = startSession({ ...freshState(), sound: false }, 'day', mine.map((q) => q.id), 1)
    await seed(page, { ...s, session: { ...s.session!, leg: 9999 } }) // no rest stops
    await page.goto('/#/quiz')
    const result = await page.evaluate(drive, { steps: mine.map((q) => plan(q, ok)), ok })
    expect(result.problems).toEqual([])
    expect(result.done).toBe(mine.length)
    await expect(page.locator('.result')).toBeVisible()
    expect(errors).toEqual([])
  })
}

test('home, settings, reminder, device code and number cards', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.clock.install({ time: at('2026-12-22') })
  await page.goto('/')
  await page.getByLabel('Where you will drive first').fill('Lake Tahoe')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Lake Tahoe')).toBeVisible()
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Add to my calendar' }).click()])
  expect(file.suggestedFilename()).toBe('permit-road-trip.ics')
  const text = await (await file.createReadStream()).toArray().then((c) => Buffer.concat(c as Buffer[]).toString())
  expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(7)
  expect(text).toContain('DTSTART:20261222T190000')

  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByLabel('Test date').fill('2026-12-25')
  await page.getByRole('button', { name: 'Copy my code' }).click()
  await expect(page.getByText(/^Copied/)).toBeVisible()
  const code = await page.evaluate(() => navigator.clipboard.readText())
  await page.getByRole('button', { name: 'Start over' }).click()
  await page.getByRole('button', { name: 'Yes, delete all progress' }).click()
  await expect(page.getByLabel('Test date')).toHaveValue('')
  await page.getByLabel('Progress code').fill(code)
  await page.getByRole('button', { name: 'Load this code' }).click()
  await expect(page.getByLabel('Test date')).toHaveValue('2026-12-25')
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByText('3 days away')).toBeVisible()
  await expect(page.getByText(/7 quizzes left/)).toBeVisible()

  await page.goto('/#/numbers')
  const card = page.getByRole('button', { name: 'Fire hydrant' })
  await card.click()
  await expect(page.getByRole('button', { name: '15 feet' })).toHaveAttribute('aria-pressed', 'true')
})

test('no screen scrolls sideways, and lost links go home', async ({ page }) => {
  let s = freshState()
  for (const [i, r] of RULES.entries()) s = record(s, r.questions[0].id, i % 3 > 0, '2026-12-20', 'quiz')
  s = { ...s, days: Object.fromEntries(([1, 2, 3, 4, 5, 6] as DayNo[]).map((d) => [d, { on: '2026-12-20', right: 11, total: 16, missed: [] }])), exams: [{ on: '2026-12-20', right: 30, total: 36 }] }
  await seed(page, s)
  for (const h of ['', 'notebook', 'numbers', 'exam', 'fix', 'lesson']) {
    await page.goto(`/#/${h}`); await page.reload()
    await expect(page.locator('main')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), h).toBeLessThanOrEqual(0)
  }
  for (const h of ['quiz', 'result', 'nonsense']) { await page.goto(`/#/${h}`); await page.reload(); await expect(page.locator('.home')).toBeVisible() }
})
