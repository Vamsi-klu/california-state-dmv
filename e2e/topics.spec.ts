import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { SHORT, TEST_LEN, factsIn, testDrill, testPage } from '../src/lib/bank'
import { freshState } from '../src/lib/engine'
import type { State } from '../src/lib/engine'
import { answerQuestion, at, bank, problems, saved, signIn } from './helpers'
import { drive, plan } from './sweep'

const next = (page: Page) => page.locator('.feedback .go').click()
const factOf = (id: string) => bank.question.get(id)!.fact
const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
/** A drill that asks these questions, in this order. */
const ask = (items: string[], key: string, name = 'Everything'): State => ({ ...freshState(), sound: false, drill: { name, key, items, marks: [], given: [] } })

test('a topic drill: a miss comes back, gets fixed, and shows up in the score and in the topic', async ({ page }) => {
  const errors = problems(page)
  await page.clock.install({ time: at('2026-12-22') })
  await signIn(page)
  await page.goto('/#/topics')
  await expect(page.getByRole('heading', { level: 1, name: 'Topics and 20 tests' })).toBeVisible()
  await expect(page.locator('.exits li')).toHaveCount(18)
  await expect(page.locator('.shields li')).toHaveCount(20)
  await expect(page.getByRole('button', { name: 'What you missed' })).toBeDisabled()
  await page.getByRole('link', { name: 'Traffic lights' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Traffic lights' })).toBeVisible()
  await expect(page.locator('.fact-rows > li')).toHaveCount(factsIn(bank, 'lights').length)
  await page.getByRole('button', { name: `Practice ${SHORT}` }).click()

  const first = (await saved(page)).drill!
  expect(first.items).toHaveLength(SHORT)
  expect(first.items.every((id) => factOf(id).topic === 'lights')).toBe(true)
  const missed = await answerQuestion(page, false)
  await expect(page.locator('.feedback')).toContainText('This one comes back in a few questions.')
  await next(page)
  for (let i = 0; i < 3; i++) { await answerQuestion(page, true); await next(page) }
  await expect(page.getByText('3 in a row')).toBeVisible()
  await expect(page.getByText('Second try. You missed this one a moment ago.')).toBeVisible()
  const again = await answerQuestion(page, true)
  expect(again.concept).toBe(missed.concept)
  if (factOf(missed.id).questions.length > 1) expect(again.id).not.toBe(missed.id)
  await expect(page.locator('.feedback')).toContainText('Fixed.')
  await next(page)
  for (let i = 5; i < SHORT + 1; i++) { await answerQuestion(page, true); await next(page) }

  await expect(page.getByRole('heading', { level: 1, name: `${SHORT - 1} of ${SHORT} on the first try` })).toBeVisible()
  await expect(page.getByText('You fixed the one you missed on the second try.')).toBeVisible()
  await expect(page.locator('.missed > ul > li')).toHaveCount(1)
  await expect(page.locator('.missed > ul > li')).toContainText(missed.q)
  await expect(page.locator('.missed .picked')).toBeVisible()
  const s = await saved(page)
  expect(s.drill).toBeUndefined()
  expect(Object.values(s.bank!).filter((m) => m.ok)).toHaveLength(SHORT)
  await page.getByRole('button', { name: 'More in this topic' }).click()
  await expect(page.locator('.strip-top')).toContainText(`Traffic lights, 1 of ${SHORT}`)
  /* New facts come before the ones that are known by now. */
  expect((await saved(page)).drill!.items.filter((id) => !s.bank![factOf(id).id])).toHaveLength(Math.min(SHORT, factsIn(bank, 'lights').length - SHORT))
  await page.getByRole('button', { name: 'Leave' }).click()
  await expect(page.getByRole('link', { name: 'Traffic lights' })).toContainText(`${SHORT} of ${factsIn(bank, 'lights').length} known`)
  expect(errors).toEqual([])
})

test('a practice test: 36 questions, the score is saved, and mistakes lead to a fix', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const errors = problems(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await signIn(page, { ...freshState(), sound: false })
  await page.goto('/#/topics')
  await expect(page.getByRole('link', { name: 'Original test 7' })).toHaveAttribute('href', testPage(7))
  await page.getByRole('button', { name: 'Test 7, start' }).click()
  const items = (await saved(page)).drill!.items
  expect(items).toEqual(testDrill(bank, freshState(), 7).items)
  expect(items).toHaveLength(TEST_LEN)
  await expect(page.locator('.strip-top')).toContainText('Test 7, 1 of 36')
  const steps = items.map((id) => bank.question.get(id)!.q)
  const wrong = await page.evaluate(drive, { steps: steps.slice(0, 4).map((q) => plan(q, false)), ok: false })
  const right = await page.evaluate(drive, { steps: steps.slice(4).map((q) => plan(q, true)), ok: true })
  expect([...wrong.problems, ...right.problems]).toEqual([])
  await expect(page.getByRole('heading', { level: 1, name: 'You passed test 7' })).toBeVisible()
  await expect(page.getByText('32 of 36. You need 29 to pass.')).toBeVisible()
  await expect(page.locator('.missed > ul > li')).toHaveCount(4)
  /* A reload keeps the score and the list of misses. */
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'You passed test 7' })).toBeVisible()
  await expect(page.locator('.missed > ul > li')).toHaveCount(4)
  await page.getByRole('button', { name: 'Copy my mistakes' }).click()
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(factOf(items[0]).say)
  const facts = new Set(items.slice(0, 4).map((id) => factOf(id).id))
  await page.getByRole('button', { name: `Fix the ${facts.size} you missed` }).click()
  expect(new Set((await saved(page)).drill!.items.map((id) => factOf(id).id))).toEqual(facts)
  await page.getByRole('button', { name: 'Leave' }).click()
  await expect(page.getByRole('button', { name: 'Test 7, last score 32 of 36, passed' })).toContainText('32/36')
  await expect(page.getByRole('button', { name: 'What you missed' })).toContainText(`${facts.size} to fix`)
  expect((await saved(page)).runs![7]).toMatchObject({ right: 32, total: 36 })
  expect(errors).toEqual([])
})

test('the score page comes back after a reload, but not after leaving it or a long time later', async ({ page }) => {
  await page.clock.install({ time: at('2026-12-22') })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await signIn(page, { ...freshState(), sound: false })
  const score = page.locator('.drill-score'), topics = page.getByRole('heading', { level: 1, name: 'Topics and 20 tests' })
  const finish = async () => {
    await page.getByRole('button', { name: 'Test 3, ' }).click()
    await expect(page.locator('.strip-top')).toContainText('Test 3, 1 of 36')
    const steps = (await saved(page)).drill!.items.map((id) => plan(bank.question.get(id)!.q, false))
    await page.evaluate(drive, { steps, ok: false })
    await expect(score).toContainText(`0 of ${TEST_LEN}`)
  }
  await page.goto('/#/topics')
  await finish()
  for (let i = 0; i < 2; i++) { await page.reload(); await expect(score).toContainText(`0 of ${TEST_LEN}`) }
  await expect(page.locator('.missed > ul > li')).toHaveCount(TEST_LEN)
  await page.getByRole('button', { name: 'Back to topics' }).click()
  await expect(topics).toBeVisible()
  await page.goto('/#/drill')
  await expect(topics).toBeVisible()

  await finish()
  await page.clock.fastForward('59:00')
  await page.reload()
  await expect(score).toBeVisible()
  await page.clock.fastForward('02:00')
  await page.reload()
  await expect(topics).toBeVisible()
})

test('after a miss the panel names both answers, and nothing makes the right one look wrong', async ({ page }) => {
  const errors = problems(page)
  await signIn(page, ask(['hill.1', 'bike-lane-200.1', 'roundabout-way.2', 'downhill-curb.1', 'hill.3'], 'test-1'))
  await page.goto('/#/drill')
  const panel = page.locator('.feedback.miss'), picked = panel.locator('.picked'), correct = panel.locator('.correct')
  const red = 'rgb(185, 44, 26)', style = (l: Locator, k: 'color' | 'backgroundColor') => l.evaluateAll((els, k) => els.map((e) => getComputedStyle(e)[k]), k)

  await page.getByRole('button', { name: 'Trucks entering the road' }).click()
  await expect(picked).toHaveText('You picked: Trucks entering the road')
  await expect(correct).toHaveText('Right answer: A steep downhill')
  await next(page)

  await answerQuestion(page, false)
  await expect(picked).toHaveText('You picked: 100 feet')
  await expect(correct).toHaveText('Right answer: 200 feet')
  await expect(page.locator('.dial')).toContainText('Right answer')
  await expect(page.locator('.dial output')).toContainText('200')
  expect(await style(page.locator('.dial output'), 'color')).not.toContain(red)
  await next(page)

  const order = await answerQuestion(page, false)
  if (order.kind !== 'order') throw new Error(order.kind)
  await expect(page.getByRole('heading', { name: 'The right order' })).toBeVisible()
  await expect(page.locator('.order .step')).toHaveText(order.steps.map((s, i) => `${i + 1}${s}`))
  expect([...await style(page.locator('.order .step'), 'color'), ...await style(page.locator('.order .step b'), 'backgroundColor')]).not.toContain(red)
  await expect(picked).toHaveCount(0)
  await expect(correct).toHaveCount(0)
  await next(page)

  await answerQuestion(page, false)
  await expect(page.getByRole('img', { name: 'Car parked downhill beside a curb. Wheels right.' })).toBeVisible()
  await expect(picked).toHaveText('You picked: Wheels left')
  await next(page)

  await answerQuestion(page, false)
  await expect(picked).toHaveText(/^You picked: Yellow diamond/)
  await expect(correct).toHaveText('Right answer: the one shown here')
  expect(errors).toEqual([])
})

test('the second tap of a double tap neither skips the explanation nor answers the next question', async ({ page }) => {
  await page.clock.install({ time: at('2026-12-22') })
  await signIn(page, ask(['hill.1', 'merge.1', 'hill.1', 'hill.3'], 'test-1'))
  await page.goto('/#/drill')
  const answer = (id: string) => page.locator(`[data-q="${id}"] .plate`).first(), go = page.locator('.feedback .go')
  /* A plain tap at that spot. A locator would wait until it is listened to. */
  const tap = async (l: Locator) => { await l.scrollIntoViewIfNeeded(); const r = (await l.boundingBox())!; await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2) }
  await expect(answer('hill.1')).toBeVisible()
  /* Now time stands still, so every tap comes in the first moment, however slow this computer is. */
  await page.clock.pauseAt(at('2026-12-22').getTime() + 3_600_000)
  const wait = () => page.clock.runFor(400)
  await wait()

  await tap(answer('hill.1'))
  await expect(go).toBeVisible()
  await tap(go)
  await expect(answer('hill.1')).toBeVisible()
  await wait()
  await tap(go)
  await expect(answer('merge.1')).toBeVisible()
  await tap(answer('merge.1'))
  await expect(go).toHaveCount(0)
  await wait()
  await tap(answer('merge.1'))
  await expect(go).toBeVisible()

  /* A busy phone may only get to a tap when that moment is over. It still does not count. */
  if (test.info().project.use.hasTouch) {
    const touch = await page.context().newCDPSession(page), r = (await go.boundingBox())!
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: r.x + r.width / 2, y: r.y + r.height / 2 }] })
    await wait()
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await page.waitForTimeout(100)
    await expect(answer('merge.1')).toBeVisible()
  }

  /* Keys are never held back, and neither is anything that was there before. */
  await page.keyboard.press('Enter')
  await expect(answer('hill.1')).toBeVisible()
  await page.keyboard.press('1')
  await expect(go).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(answer('hill.3')).toBeVisible()
  await tap(page.getByRole('button', { name: 'Leave' }))
  await expect(page.locator('.open-drill')).toContainText('3 of 4 answered')
})

test('with a keyboard, the next question gets the focus and the number keys answer it', async ({ page }) => {
  await signIn(page, ask(['hill.1', 'merge.1', 'hill.3'], 'test-1'))
  await page.goto('/#/drill')
  for (const id of ['hill.1', 'merge.1', 'hill.3']) {
    await expect(page.locator(`[data-q="${id}"] h1`)).toBeFocused()
    expect(await page.locator('#question-text').evaluate((e) => getComputedStyle(e).outlineStyle)).toBe('none')
    await page.keyboard.press('2')
    await expect(page.locator('.feedback .go')).toBeFocused()
    await page.keyboard.press('Enter')
  }
  await expect(page.locator('.drill-score h1')).toBeFocused()
})

test('reloading in the middle keeps the place, and an open drill can be resumed or dropped', async ({ page }) => {
  await signIn(page)
  await page.goto('/#/topics')
  await page.getByRole('button', { name: 'Most asked' }).click()
  await answerQuestion(page, true)
  await next(page)
  await answerQuestion(page, false)
  await page.reload()
  await expect(page.locator('.strip-top')).toContainText(`Most asked, 3 of ${SHORT + 1}`)
  const third = await answerQuestion(page, true)
  expect(third.id).toBe((await saved(page)).drill!.items[2])
  await page.getByRole('button', { name: 'Leave' }).click()
  await expect(page.locator('.open-drill')).toContainText(`3 of ${SHORT + 1} answered`)
  await page.getByRole('button', { name: 'Keep going' }).click()
  await expect(page.locator('.strip-top')).toContainText(`Most asked, 4 of ${SHORT + 1}`)
  await page.goBack()
  await page.getByRole('button', { name: 'Drop it' }).click()
  await expect(page.getByRole('dialog', { name: 'Close "Most asked"?' })).toContainText(`You answered 3 of ${SHORT + 1}. Your answers still count.`)
  await page.getByRole('button', { name: 'Close it' }).click()
  await expect(page.locator('.open-drill')).toHaveCount(0)
  expect((await saved(page)).drill).toBeUndefined()
  await page.goto('/#/drill')
  await expect(page.getByRole('heading', { level: 1, name: 'Topics and 20 tests' })).toBeVisible()
})

test('a half-done topic or test is picked up from its own page', async ({ page }) => {
  const d = testDrill(bank, freshState(), 3)
  await signIn(page, { ...freshState(), sound: false, drill: { ...d, marks: [true, true], given: ['a', 'b'] } })
  await page.goto('/#/topics')
  await page.getByRole('button', { name: 'Test 3, go on, 2 answered' }).click()
  await expect(page.locator('.strip-top')).toContainText('Test 3, 3 of 36')
  await page.goto('/#/topics/dui')
  await page.getByRole('button', { name: 'Practice 10' }).click()
  await expect(page.getByRole('dialog', { name: 'Test 3 is still open' })).toContainText('You answered 2 of 36.')
  await page.getByRole('button', { name: 'Start the new one' }).click()
  await answerQuestion(page, true)
  await page.goto('/#/topics/dui')
  await page.getByRole('button', { name: `Keep going, 1 of ${SHORT} done` }).click()
  await expect(page.locator('.strip-top')).toContainText(`Alcohol and drugs, 2 of ${SHORT}`)
})

test('a drill whose questions are gone is dropped, and one reloaded after its last answer shows the score', async ({ page }) => {
  await signIn(page, ask(['hill.1', 'no-such-fact.1'], 'warn'))
  await page.goto('/#/drill')
  await expect(page.getByRole('heading', { level: 1, name: 'Topics and 20 tests' })).toBeVisible()
  await expect(page.locator('.open-drill')).toHaveCount(0)
  await expect.poll(async () => (await saved(page)).drill).toBeUndefined()

  const page2 = await page.context().browser()!.newPage({ baseURL: test.info().project.use.baseURL })
  await signIn(page2, { ...freshState(), drill: { name: 'Warning signs', key: 'warn', items: ['hill.1', 'merge.1'], marks: [true, true], given: ['x', 'y'] } })
  await page2.goto('/#/drill')
  await expect(page2.getByRole('heading', { level: 1, name: 'Clean run' })).toBeVisible()
  await page2.close()
})

test('works offline after the first visit, and says so when the questions never loaded', async ({ page, context }) => {
  await signIn(page)
  await page.route('**/api/bank*', (r) => r.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"The questions are not ready yet. Try again in a minute."}' }))
  await page.goto('/#/topics')
  await expect(page.getByRole('alert')).toContainText('not ready yet')
  await page.unroute('**/api/bank*')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.locator('.exits li')).toHaveCount(18)

  await context.setOffline(true)
  await page.getByRole('link', { name: 'Speed limits' }).click()
  await page.getByRole('button', { name: `Practice ${SHORT}` }).click()
  for (let i = 0; i < 2; i++) { await answerQuestion(page, true); await next(page) }
  await context.setOffline(false)
  /* The saved copy is used at once on the next visit, even when the server cannot answer. */
  await page.route('**/api/bank*', (r) => r.abort())
  await page.reload()
  await expect(page.locator('.strip-top')).toContainText(`Speed limits, 3 of ${SHORT}`)
})

test('topic pages fit the screen, and an unknown topic shows the overview', async ({ page }) => {
  await signIn(page, { ...freshState(), bank: Object.fromEntries(bank.facts.map((f, i) => [f.id, { n: 1, r: i % 2, ok: i % 2 === 1, on: '2026-12-22', q: f.questions[0].id }])) })
  for (const part of ['', ...bank.topics.map((t) => `/${t.id}`), '/nonsense']) {
    await page.goto(`/#/topics${part}`)
    await expect(page.locator('main h1')).toHaveText(bank.topics.find((t) => `/${t.id}` === part)?.name ?? 'Topics and 20 tests')
    expect(await wide(page), part).toBeLessThanOrEqual(0)
    const small = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('main a, main button')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height < 43.5 }).map((e) => e.textContent))
    expect(small, part).toEqual([])
  }
})

/* Every question from the 20 tests, answered right and wrong in the real page, in parts that run side by side. */
const all = bank.facts.flatMap((f) => f.questions)
for (const ok of [true, false]) for (const part of [0, 1, 2]) {
  test(`every practice test question works when answered ${ok ? 'right' : 'wrong'}, part ${part + 1}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const errors = problems(page)
    const mine = all.filter((_, i) => i % 3 === part)
    /* A practice test does not bring misses back, so each question comes once. */
    await signIn(page, ask(mine.map((q) => q.id), 'test-1'))
    await page.goto('/#/drill')
    const result = await page.evaluate(drive, { steps: mine.map((q) => plan(q, ok)), ok })
    expect(result.problems).toEqual([])
    expect(result.done).toBe(mine.length)
    await expect(page.locator('.drill-score')).toBeVisible()
    await expect(page.locator('.drill-score')).toContainText(`${ok ? mine.length : 0} of ${mine.length}`)
    expect(errors).toEqual([])
  })
}
