import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { CONCEPT, QUESTION, QUESTIONS, RULES } from '../src/data'
import type { Question } from '../src/data'
import { DAYS, EXAM_LEN, answerText, choicesFor, freshState, record, rulesForDay } from '../src/lib/engine'
import type { Session, State, StopId } from '../src/lib/engine'
import { plain } from '../src/lib/points'
import { answerFour, answerQuestion, at, currentQuestion, problems, readCards, saved, signIn } from './helpers'
import { drive, driveExam, plan } from './sweep'

/** The first study days are done, with every question right. */
const studied = (upTo: number, on = '2026-12-22'): State => {
  let s = freshState()
  for (const { day } of DAYS.slice(0, upTo)) {
    const ids = rulesForDay(day)
    for (const id of ids) { s = record(s, `${id}-1`, true, on, 'quiz'); s.concepts[id].studied = true }
    s.days[day] = { on, right: ids.length, total: ids.length, missed: [] }
  }
  return s
}
const FIRST_DAY = rulesForDay(1).length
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
  await expect(page.getByRole('heading', { name: `4 down, ${FIRST_DAY - 4} to go` })).toBeVisible()
  const four = first.session!.rules!.slice(0, 4)
  expect(Object.keys((await saved(page)).session!.answers).map((q) => QUESTION.get(q)!.concept).sort()).toEqual([...four].sort())
  await page.getByRole('button', { name: 'Save and stop here' }).click()
  await page.reload()
  await expect(page.getByText(`${FIRST_DAY - 4} rules left today`)).toBeVisible()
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
  for (const id of ids.slice(0, -4)) s.concepts[id] = { seen: 1, right: 1, wrong: 0, lastRight: true, needsLesson: false, studied: true }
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
  await page.clock.install({ time: at('2026-12-26') })
  const s = studied(3, '2026-12-24')
  s.days[8] = { on: '2026-12-25', right: 36, total: 36, missed: [] }
  await signIn(page, s)
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Practice test 1' })).toBeVisible()
  await expect(page.getByText(`Day 5 of ${DAYS.length}`)).toBeVisible()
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

test('the final test passes at 29 of 36 and finishes the trip', async ({ page }) => {
  await page.clock.install({ time: at('2026-12-29') })
  const s = studied(3)
  for (const [i, d] of ([8, 4, 5, 6] as StopId[]).entries()) s.days[d] = { on: `2026-12-2${i + 5}`, right: 30, total: 36, missed: [] }
  await signIn(page, s)
  await page.goto('/')
  await page.getByRole('button', { name: 'Start final test' }).click()
  await takeTest(page, 7)
  await expect(page.getByRole('heading', { level: 1, name: 'You passed' })).toBeVisible()
  await expect(page.getByText(/^29 of 36/)).toBeVisible()
  await expect(page.getByText('That was the last stop.')).toBeVisible()
  await page.getByRole('button', { name: 'Later' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'You drove the whole route' })).toBeVisible()
})

test('the revision day: say four rules, check them, get asked about the ones that were not sure, and come back later', async ({ page }) => {
  const errors = problems(page)
  await page.clock.install({ time: at('2026-12-25') })
  await signIn(page, { ...studied(3, '2026-12-24'), sound: false })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Revision' })).toBeVisible()
  await expect(page.getByText(`all ${RULES.length} rules on ${Math.ceil(RULES.length / 4)} cards`)).toBeVisible()
  await expect(page.getByRole('radio', { name: /^4 cards/ })).toBeChecked()
  await page.getByRole('button', { name: 'Start revision' }).click()

  /* First only the names. Then what they say, and which ones did not come to mind. */
  const card = (await saved(page)).session!.rules!.slice(0, 4).map((id) => CONCEPT.get(id)!)
  await expect(page.locator('.recap h2')).toHaveText(card.map((r) => r.title))
  await expect(page.locator('.recap .points')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Back', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Show the rules' }).click()
  await expect(page.locator('.recap > li').first().locator('.points li')).toHaveText(card[0].points.map(plain))
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  const unsure = (i: number) => page.getByRole('button', { name: `Not sure: ${card[i].title}`, exact: true })
  await unsure(1).click(); await unsure(3).click(); await unsure(0).click(); await unsure(0).click()
  await expect(unsure(1)).toHaveAttribute('aria-pressed', 'true')
  await expect(unsure(0)).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: 'Ask me about those 2' }).click()

  /* One question for each of them. "Back" leads to the card and changes nothing. */
  const first = await currentQuestion(page)
  expect(first.concept).toBe(card[1].id)
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.locator('.recap .points')).toHaveCount(4)
  await expect(page.locator('.not-sure')).toHaveCount(0)
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  expect((await currentQuestion(page)).id).toBe(first.id)
  await answerQuestion(page, false)
  await page.locator('.feedback .go').click()
  await expect(page.locator(`[data-q="${first.id}"]`)).toHaveCount(0)
  expect((await answerQuestion(page, true)).concept).toBe(card[3].id)
  await page.locator('.feedback .go').click()
  await expect(page.getByText(`Card 2 of ${Math.ceil(RULES.length / 4)}`)).toBeVisible()

  /* Three more cards without a doubt: one question each, then a rest stop. */
  for (let i = 0; i < 3; i++) {
    await page.getByRole('button', { name: 'Show the rules' }).click()
    if (!i) {
      /* A look back does not close the card or lose a mark. */
      const third = page.locator('.not-sure').nth(2)
      await third.click()
      await page.getByRole('button', { name: 'Back', exact: true }).click()
      await expect(page.locator('.feedback')).toBeVisible()
      await page.getByRole('button', { name: 'Next', exact: true }).click()
      await expect(third).toHaveAttribute('aria-pressed', 'true')
      await third.click()
    }
    await page.getByRole('button', { name: 'I knew them all' }).click()
    await answerQuestion(page, true)
    await page.locator('.feedback .go').click()
  }
  await expect(page.getByRole('heading', { name: `4 down, ${Math.ceil(RULES.length / 4) - 4} to go` })).toBeVisible()
  await page.getByRole('button', { name: 'Save and stop here' }).click()
  await expect(page.getByText(`${Math.ceil(RULES.length / 4) - 4} cards left today`)).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Keep driving' }).click()
  await expect(page.getByText(`Card 5 of ${Math.ceil(RULES.length / 4)}`)).toBeVisible()
  const s = await saved(page)
  expect(s.session!.items).toHaveLength(5)
  expect(s.concepts[card[1].id]).toMatchObject({ needsLesson: true })
  expect(s.concepts[card[3].id]).toMatchObject({ needsLesson: false, dueOn: '2026-12-26' })
  expect(errors).toEqual([])
})

test('the last card of the revision finishes the day, and tomorrow is practice test 1', async ({ page }) => {
  await page.clock.install({ time: at('2026-12-25') })
  const rules = RULES.slice(-6).map((r) => r.id)
  await signIn(page, { ...studied(3, '2026-12-24'), sound: false, leg: 32, session: { kind: 'review', day: 8, rules, items: [], learned: 0, answers: {}, given: {}, idx: 0, leg: 32 } })
  await page.goto('/#/quiz')
  for (const last of [false, true]) {
    await expect(page.locator('.recap > li')).toHaveCount(last ? 2 : 4)
    await page.keyboard.press('ArrowRight')
    await expect(page.locator('.recap .points').first()).toBeVisible()
    await page.keyboard.press('ArrowRight')
    await answerQuestion(page, true)
    await page.getByRole('button', { name: last ? 'Finish revision' : 'Next', exact: true }).click()
  }
  await expect(page.getByRole('heading', { level: 1, name: 'Revision done' })).toBeVisible()
  await expect(page.getByText('2 of 2 right on the checks.')).toBeVisible()
  await page.getByRole('button', { name: 'Back to the route' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Day 4 is done' })).toBeVisible()
  await expect(page.getByText('Tomorrow: Practice test 1')).toBeVisible()
})

test('a finished day opens again for rules that were added later, and only for those', async ({ page }) => {
  await page.clock.install({ time: at('2026-12-27') })
  const s = studied(3, '2026-12-22'), fresh = rulesForDay(1).slice(-2)
  for (const id of fresh) delete s.concepts[id]
  s.days[1] = { ...s.days[1]!, right: FIRST_DAY - 2, total: FIRST_DAY - 2 }
  s.days[4] = { on: '2026-12-26', right: 31, total: 36, missed: [] }
  await signIn(page, { ...s, sound: false })
  await page.goto('/')
  await expect(page.getByText('2 new rules to learn')).toBeVisible()
  await expect(page.getByText('You finished this day before. 2 rules are new')).toBeVisible()
  await page.getByRole('button', { name: 'Start day 1' }).click()
  await readCards(page, 2)
  for (const _ of fresh) { await answerQuestion(page, true); await page.locator('.feedback .go').click() }
  await expect(page.getByRole('heading', { level: 1, name: 'Day 1 done' })).toBeVisible()
  await page.getByRole('button', { name: 'Back to the route' }).click()
  /* Nothing else is new, so the revision comes next, today. The test from yesterday keeps its result. */
  await expect(page.getByRole('heading', { level: 1, name: 'Revision' })).toBeVisible()
  await expect(page.locator('.route li').first()).toContainText(`${FIRST_DAY} of ${FIRST_DAY} right`)
  await expect(page.locator('.route li').nth(4)).toContainText('31 of 36 right')
  await expect(page.getByRole('button', { name: 'Start revision' })).toBeVisible()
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
  const signs = RULES.filter((r) => r.topic === 'signs').slice(0, 16)
  await page.clock.install({ time: at('2026-12-22') })
  await signIn(page, {
    v: 1, sound: true, leg: 4, driveAhead: false, asked: {}, exams: [], activeDates: ['2026-12-21'], reason: 'Tahoe',
    days: { 1: { on: '2026-12-21', right: 15, total: 16, missed: ['s-stop-1'] } },
    concepts: Object.fromEntries(signs.map((r, i) => [r.id, { seen: 1, right: i ? 1 : 0, wrong: i ? 0 : 1, lastRight: !!i, needsLesson: !i, missedOn: i ? undefined : '2026-12-21', lastMissedQ: i ? undefined : 's-stop-1' }])),
  })
  await page.goto('/')
  await expect(page.getByText(`15 of ${RULES.length} rules known`)).toBeVisible()
  await expect(page.getByText('Tahoe')).toBeVisible()
  await page.getByRole('button', { name: 'Coach me on 1 mistake' }).click()
  await page.getByRole('button', { name: 'Skip coaching for now' }).click()
  await expect(page.getByRole('button', { name: 'Next rule' })).toBeVisible()
  expect((await saved(page)).session!.rules).toEqual(rulesForDay(1).slice(16))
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

test('on a small phone "Next" is in reach after the longest explanations', async ({ page }) => {
  const words = (q: Question) => CONCEPT.get(q.concept)!.points.join().length + (q.why?.length ?? 0)
  const ids = QUESTIONS.filter((q) => q.kind === 'mc' && !q.visual).sort((a, b) => words(b) - words(a)).filter((q, i, all) => all.findIndex((x) => x.concept === q.concept) === i).slice(0, 5).map((q) => q.id)
  await signIn(page, { ...freshState(), sound: false, session: studySession(ids) })
  await page.setViewportSize({ width: 375, height: 548 })
  await page.goto('/#/quiz')
  for (const id of ids) {
    await expect(page.locator(`[data-q="${id}"]`)).toBeVisible()
    /* The last two on a phone held sideways. */
    if (id === ids[3]) await page.setViewportSize({ width: 844, height: 390 })
    await answerQuestion(page, false)
    const go = page.locator('.feedback .go')
    await expect(go).toBeInViewport({ ratio: 1 })
    await expect(page.locator('.feedback h2')).toBeInViewport({ ratio: 1 })
    /* The end of the text comes out from under the button. */
    await page.locator('.feedback .handbook').click({ trial: true })
    await expect(go).toBeInViewport({ ratio: 1 })
    if (id === ids[2]) {
      /* Looking back from the end of this text starts at the top of the one before. */
      await page.locator('.feedback').getByRole('button', { name: 'Back' }).click()
      await expect(page.locator(`[data-q="${ids[1]}"]`)).toBeVisible()
      await expect(page.locator('.feedback h2')).toBeInViewport({ ratio: 1 })
      /* Right after a card appears, taps on it do not count. */
      await page.waitForTimeout(400)
      await go.click()
      await expect(page.locator(`[data-q="${id}"]`)).toBeVisible()
      await page.waitForTimeout(400)
    }
    await go.click()
  }
})

/* Every question in the bank, answered right and wrong in the real page, in parts that run side by side. */
for (const ok of [true, false]) for (const part of [0, 1, 2, 3, 4, 5]) {
  test(`every question works when answered ${ok ? 'right' : 'wrong'}, part ${part + 1}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const errors = problems(page)
    const mine = QUESTIONS.filter((_, i) => i % 6 === part)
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
  expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(DAYS.length)
  expect(text).toContain('DTSTART:20261222T190000')
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByLabel('Test date').fill('2026-12-25')
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByText('3 days away')).toBeVisible()
  await expect(page.getByText(`${DAYS.length} days of the plan left`)).toBeVisible()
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
