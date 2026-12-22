import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { QUESTION, QUESTIONS, RULES } from '../src/data'
import { EXAM_LEN, answerText, choicesFor, freshState, record, rulesForDay } from '../src/lib/engine'
import type { DayNo, Session, State } from '../src/lib/engine'
import { answerFour, answerQuestion, at, problems, readCards, saved, signIn } from './helpers'
import { drive, driveExam, plan } from './sweep'

const studied = (upTo: number, on = '2026-12-22'): State => {
  let s = freshState()
  for (let d = 1; d <= upTo; d++) {
    for (const id of rulesForDay(d as DayNo)) { s = record(s, `${id}-1`, true, on, 'quiz'); s.concepts[id].studied = true }
    s.days[d as DayNo] = { on, right: 32, total: 32, missed: [] }
  }
  return s
}
const studySession = (ids: string[]): Session => ({ kind: 'study', day: 1, items: ids, rules: ids.map((q) => QUESTION.get(q)!.concept), learned: ids.length, answers: {}, given: {}, idx: 0, leg: 9999 })

test('study: read four rules, get tested on those four, rest, stop and come back', async ({ page }) => {
  const errors = problems(page)
  await signIn(page)
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Signs, signals and lanes' })).toBeVisible()
  await page.getByRole('button', { name: 'Start day 1' }).click()
  await readCards(page)
  const first = await saved(page)
  await answerFour(page, (i) => i !== 1)
  await expect(page.getByRole('heading', { name: '4 down, 28 to go' })).toBeVisible()
  const four = first.session!.rules!.slice(0, 4)
  expect(Object.keys((await saved(page)).session!.answers).map((q) => QUESTION.get(q)!.concept).sort()).toEqual([...four].sort())
  await page.getByRole('button', { name: 'Save and stop here' }).click()
  await page.reload()
  await expect(page.getByText('28 rules left today')).toBeVisible()
  await page.getByRole('button', { name: 'Keep driving' }).click()
  await expect(page.getByRole('button', { name: 'Next rule' })).toBeVisible()
  await page.getByRole('button', { name: 'Next rule' }).click()
  await page.reload()
  expect((await saved(page)).session!.learned).toBe(6 - 1)
  expect(errors).toEqual([])
})

test('the last block of a study day finishes it, and tomorrow opens with coaching', async ({ page }) => {
  await page.clock.install({ time: at('2026-12-22') })
  const s = freshState()
  const ids = rulesForDay(1)
  for (const id of ids.slice(0, 28)) s.concepts[id] = { seen: 1, right: 1, wrong: 0, lastRight: true, needsLesson: false, studied: true }
  await signIn(page, s)
  await page.goto('/')
  await page.getByRole('button', { name: 'Start day 1' }).click()
  await readCards(page)
  const missed = await answerFour(page, (i) => i > 1)
  await expect(page.getByRole('heading', { level: 1, name: 'Day 1 done' })).toBeVisible()
  await page.getByRole('button', { name: 'Later' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Day 1 is done' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Coach me on 2 mistakes' })).toBeVisible()

  await page.clock.setFixedTime(at('2026-12-23'))
  await page.reload()
  await page.getByRole('button', { name: 'Coach me on 2 mistakes' }).click()
  const taught: string[] = []
  for (let i = 0; i < 2; i++) {
    await expect(page.locator('.miss-review .correct')).toBeVisible()
    await page.getByRole('button', { name: 'Got it, test me' }).click()
    taught.push((await answerQuestion(page, true)).concept)
    await page.locator('.feedback .go').click()
  }
  expect(taught.sort()).toEqual([...missed].sort())
  await expect(page.getByRole('heading', { name: 'All fixed' })).toBeVisible()
  await page.getByRole('button', { name: 'Start day 2' }).click()
  await expect(page.getByRole('button', { name: 'Next rule' })).toBeVisible()
})

/** Real clicks for the first three questions, then the same presses from inside the page. */
const takeTest = async (page: Page, wrong: number) => {
  const items = (await saved(page)).session!.items
  expect(items).toHaveLength(EXAM_LEN)
  const picks = items.map((id, i) => ({ id, text: choicesFor(QUESTION.get(id)!).find((c) => c.ok === i >= wrong)!.text }))
  for (let i = 0; i < 3; i++) {
    await expect(page.getByText(`Question ${i + 1} of ${EXAM_LEN}`)).toBeVisible()
    await page.getByRole('radio', { name: picks[i].text, exact: true }).check()
    await page.locator('form .go').click()
  }
  await page.evaluate(driveExam, picks.slice(3))
  return picks.slice(0, wrong)
}

test('test day: 28 of 36 is not a pass, and coaching covers every mistake with what you picked', async ({ page }) => {
  const errors = problems(page)
  await page.clock.install({ time: at('2026-12-25') })
  await signIn(page, studied(3, '2026-12-24'))
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Practice test 1' })).toBeVisible()
  await page.getByRole('button', { name: 'Start practice test 1' }).click()
  const items = (await saved(page)).session!.items
  expect(items.every((q) => QUESTION.get(q)!.hard)).toBe(true)
  const wrong = await takeTest(page, 8)
  await expect(page.getByRole('heading', { level: 1, name: 'Not a pass yet' })).toBeVisible()
  await expect(page.getByText(/^28 of 36/)).toBeVisible()
  await expect(page.locator('.topics li')).toHaveCount(6)
  await page.getByRole('button', { name: 'Coach me on my 8 mistakes' }).click()
  for (let i = 0; i < 2; i++) {
    const asked = await page.locator('.miss-review > p').first().textContent()
    const miss = wrong.find((w) => QUESTION.get(w.id)!.q === asked)!
    await expect(page.locator('.picked')).toContainText(miss.text)
    await expect(page.locator('.correct')).toContainText(answerText(QUESTION.get(miss.id)!))
    await page.getByRole('button', { name: 'Got it, test me' }).click()
    const next = await answerQuestion(page, i === 0)
    expect(next.concept).toBe(QUESTION.get(miss.id)!.concept)
    expect(next.id).not.toBe(miss.id)
    await page.locator('.feedback .go').click()
  }
  await expect(page.getByLabel('1 of 8 fixed')).toBeVisible()
  expect(errors).toEqual([])
})

test('day 7 passes at 29 of 36 and finishes the trip', async ({ page }) => {
  await page.clock.install({ time: at('2026-12-28') })
  const s = studied(3)
  for (const d of [4, 5, 6] as DayNo[]) s.days[d] = { on: `2026-12-2${d + 1}`, right: 30, total: 36, missed: [] }
  await signIn(page, s)
  await page.goto('/')
  await page.getByRole('button', { name: 'Start final test' }).click()
  await takeTest(page, 7)
  await expect(page.getByRole('heading', { level: 1, name: 'You passed' })).toBeVisible()
  await expect(page.getByText(/^29 of 36/)).toBeVisible()
  await page.getByRole('button', { name: 'Later' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'You drove the whole route' })).toBeVisible()
})

test('a rule missed twice in coaching comes back at the end', async ({ page }) => {
  await page.clock.install({ time: at('2026-12-23') })
  await signIn(page, record(studied(1), 's-stop-1', false, '2026-12-22', 'quiz', 'With your front wheels just inside the intersection'))
  await page.goto('/')
  await page.getByRole('button', { name: 'Coach me on 1 mistake' }).click()
  await expect(page.locator('.picked')).toContainText('With your front wheels')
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

test('progress from the first version carries over', async ({ page }) => {
  const errors = problems(page)
  const signs = RULES.filter((r) => r.topic === 'signs')
  await page.clock.install({ time: at('2026-12-22') })
  await signIn(page, {
    v: 1, sound: true, leg: 4, driveAhead: false, asked: {}, exams: [], activeDates: ['2026-12-21'], reason: 'Tahoe',
    days: { 1: { on: '2026-12-21', right: 15, total: 16, missed: ['s-stop-1'] } },
    concepts: Object.fromEntries(signs.map((r, i) => [r.id, { seen: 1, right: i ? 1 : 0, wrong: i ? 0 : 1, lastRight: !!i, needsLesson: !i, missedOn: i ? undefined : '2026-12-21', lastMissedQ: i ? undefined : 's-stop-1' }])),
  })
  await page.goto('/')
  await expect(page.getByText('15 of 96 rules known')).toBeVisible()
  await expect(page.getByText('Tahoe')).toBeVisible()
  await page.getByRole('button', { name: 'Coach me on 1 mistake' }).click()
  await page.getByRole('button', { name: 'Skip coaching for now' }).click()
  await expect(page.getByRole('button', { name: 'Next rule' })).toBeVisible()
  expect((await saved(page)).session!.rules!.every((r) => r.startsWith('l-'))).toBe(true)
  expect(errors).toEqual([])
})

test('the answer stays in view while the cars drive off', async ({ page }) => {
  await signIn(page, { ...freshState(), session: studySession(['y-fourway-1', 'p-hill-1']) })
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

test('on a small iPhone "Next" is in reach after every kind of question', async ({ page }) => {
  const ids = ['y-truck-1', 'p-hill-1', 'd-skid-1', 's-stop-1', 'y-tee-1']
  await signIn(page, { ...freshState(), sound: false, session: studySession(ids) })
  for (const [width, height] of [[393, 659], [375, 548]]) {
    await page.setViewportSize({ width, height })
    await page.goto('/#/quiz')
    for (const id of width === 393 ? ids.slice(0, 3) : ids.slice(3)) {
      await expect(page.locator(`[data-q="${id}"]`)).toBeVisible()
      await answerQuestion(page, false)
      const go = page.locator('.feedback .go')
      await expect(go).toBeInViewport({ ratio: 1 })
      /* Scrolled down, all of the explanation can be read, and the button is still there. */
      await expect(async () => {
        await page.evaluate(() => scrollTo({ top: 9999, behavior: 'instant' }))
        await expect(page.locator('.feedback .handbook')).toBeInViewport({ ratio: 1, timeout: 500 })
      }).toPass()
      await expect(go).toBeInViewport({ ratio: 1 })
      await go.click()
    }
  }
})

/* Every question in the bank, answered right and wrong in the real page, in parts that run side by side. */
for (const ok of [true, false]) for (const part of [0, 1, 2]) {
  test(`every question works when answered ${ok ? 'right' : 'wrong'}, part ${part + 1}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const errors = problems(page)
    const mine = QUESTIONS.filter((_, i) => i % 3 === part)
    await signIn(page, { ...freshState(), sound: false, session: studySession(mine.map((q) => q.id)) })
    await page.goto('/#/quiz')
    const result = await page.evaluate(drive, { steps: mine.map((q) => plan(q, ok)), ok })
    expect(result.problems).toEqual([])
    expect(result.done).toBe(mine.length)
    await expect(page.locator('.result')).toBeVisible()
    expect(errors).toEqual([])
  })
}

test('home, settings, reminder and number cards', async ({ page }) => {
  await page.clock.install({ time: at('2026-12-22') })
  await signIn(page)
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
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByText('3 days away')).toBeVisible()
  await expect(page.getByText(/7 days of the plan left/)).toBeVisible()
  await page.goto('/#/numbers')
  await page.getByRole('button', { name: 'Fire hydrant' }).click()
  await expect(page.getByRole('button', { name: '15 feet' })).toHaveAttribute('aria-pressed', 'true')
})

test('no screen scrolls sideways, and lost links go home', async ({ page }) => {
  let s = studied(3, '2026-12-20')
  for (const [i, r] of RULES.entries()) if (i % 3 === 0) s = record(s, r.questions.at(-1)!.id, false, '2026-12-20', 'quiz', 'Something long enough to wrap on a small phone screen')
  s = { ...s, exams: [{ on: '2026-12-20', right: 30, total: 36 }] }
  await signIn(page, s)
  for (const h of ['', 'notebook', 'numbers', 'exam', 'fix', 'lesson', 'activity', 'rules', 'rules/a-crash']) {
    await page.goto(`/#/${h}`); await page.reload()
    await expect(page.locator('main')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), h).toBeLessThanOrEqual(0)
  }
  for (const h of ['quiz', 'result', 'nonsense']) { await page.goto(`/#/${h}`); await page.reload(); await expect(page.locator('.home')).toBeVisible() }
})
