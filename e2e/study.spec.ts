import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { CONCEPT, RULES } from '../src/data'
import { topDrill } from '../src/lib/bank'
import { freshState } from '../src/lib/engine'
import { plain } from '../src/lib/points'
import { PASSWORD, answerQuestion, bank, currentQuestion, placeOfRight, problems, readCards, saved, signIn } from './helpers'

/* Reading the rules back and forth, the bar at the top, and the themes. */

const title = (page: Page) => page.locator('.teach h1')
const back = (page: Page) => page.getByRole('button', { name: 'Back', exact: true })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const quiet = () => ({ ...freshState(), sound: false })

test('studying: "Back" shows earlier cards and answers again, and changes nothing', async ({ page }) => {
  const errors = problems(page)
  await signIn(page, quiet())
  await page.goto('/')
  await button(page, 'Start day 1').click()
  await expect(back(page)).toBeDisabled()
  const names: string[] = []
  for (let i = 0; i < 3; i++) { names.push((await title(page).textContent())!); await button(page, 'Next rule').click(); await expect(title(page)).not.toHaveText(names[i]) }
  await expect(page.getByText('Rule 4 of 4')).toBeVisible()
  /* All the way back, and forward again. */
  for (const name of [...names].reverse()) { await back(page).click(); await expect(title(page)).toHaveText(name) }
  await expect(back(page)).toBeDisabled()
  expect((await saved(page)).session!.learned).toBe(3)
  for (const name of names.slice(1)) { await button(page, 'Next').click(); await expect(title(page)).toHaveText(name) }
  await button(page, 'Next').click()
  await button(page, 'Test me on these').click()

  /* From a question to the last card and back to the same question. */
  const first = await currentQuestion(page)
  await back(page).click()
  await expect(page.getByText('Rule 4 of 4')).toBeVisible()
  await button(page, 'Next').click()
  expect((await currentQuestion(page)).id).toBe(first.id)
  await answerQuestion(page, false)
  await page.locator('.feedback .go').click()
  await expect(page.locator(`[data-q="${first.id}"]`)).toHaveCount(0)
  const second = await currentQuestion(page)

  /* The answered question comes back with its explanation, and cannot be answered twice. */
  await back(page).click()
  expect((await currentQuestion(page)).id).toBe(first.id)
  await expect(page.locator('.feedback')).toHaveClass(/miss/)
  const before = await saved(page)
  await page.locator('.feedback .go').click()
  expect((await currentQuestion(page)).id).toBe(second.id)
  await expect(page.locator('.feedback')).toHaveCount(0)
  expect((await saved(page)).session).toEqual(before.session)
  expect(Object.keys(before.session!.answers)).toEqual([first.id])
  expect(errors).toEqual([])
})

test('every rule on a card is a list of bullet points', async ({ page }) => {
  await signIn(page, quiet())
  await page.goto('/')
  await button(page, 'Start day 1').click()
  const rule = CONCEPT.get((await saved(page)).session!.rules![0])!
  await expect(page.locator('.teach .points li')).toHaveText(rule.points.map(plain))
  await readCards(page)
  await answerQuestion(page, true)
  expect(await page.locator('.feedback .points li').count()).toBeGreaterThan(0)
})

test('topic practice: "Back" shows the question before', async ({ page }) => {
  await signIn(page, { ...quiet(), drill: topDrill(bank, freshState()) })
  await page.goto('/#/drill')
  const first = await answerQuestion(page, true)
  await expect(back(page)).toHaveCount(0)
  await page.locator('.feedback .go').click()
  await expect(page.locator('.strip-top')).toContainText('2 of')
  await back(page).click()
  await expect(page.locator('.strip-top')).toContainText('1 of')
  await expect(page.locator(`[data-q="${first.id}"]`)).toBeVisible()
  await expect(page.locator('.feedback')).toHaveClass(/ok/)
  await page.locator('.feedback .go').click()
  await expect(page.locator('.strip-top')).toContainText('2 of')
  expect((await saved(page)).drill!.marks).toEqual([true])
})

test('coaching: the right answer moves around, and stays put on the way back to the rule', async ({ page }) => {
  test.slow()
  const missed = RULES.slice(0, 10).map((r) => [r.id, { seen: 1, right: 0, wrong: 1, lastRight: false, needsLesson: true, missedOn: '2026-01-01' }])
  await signIn(page, { ...quiet(), concepts: Object.fromEntries(missed) })
  await page.goto('/#/fix')
  const places: number[] = []
  /* Ten rules. The first four are missed once more and come back at the end. */
  for (let i = 0; i < 14; i++) {
    await button(page, 'Got it, test me').click()
    const at = await placeOfRight(page)
    if (at !== undefined) {
      places.push(at)
      if (places.length < 4) {
        await button(page, 'Back to the rule').click(); await button(page, 'Back to the question').click()
        expect(await placeOfRight(page)).toBe(at)
      }
    }
    await answerQuestion(page, i >= 4)
    await page.locator('.feedback .go').click()
  }
  await expect(page.getByRole('heading', { name: 'All fixed' })).toBeVisible()
  expect(places.length).toBeGreaterThan(7)
  expect(new Set(places).size, `places ${places.join(' ')}`).toBeGreaterThan(1)
})

test('coaching: back to the rule keeps the question', async ({ page }) => {
  await signIn(page, { ...quiet(), concepts: { 's-stop': { seen: 1, right: 0, wrong: 1, lastRight: false, needsLesson: true, missedOn: '2026-01-01', lastMissedQ: 's-stop-1', lastGiven: 'Anywhere' } } })
  await page.goto('/#/fix')
  await button(page, 'Got it, test me').click()
  const q = await currentQuestion(page)
  await button(page, 'Back to the rule').click()
  await expect(title(page)).toHaveText('Where to stop')
  await button(page, 'Back to the question').click()
  expect((await currentQuestion(page)).id).toBe(q.id)
  await answerQuestion(page, true)
})

test('rule book: search, turn pages with buttons and keys, and go on where you stopped', async ({ page }) => {
  const errors = problems(page)
  await signIn(page, quiet())
  await page.goto('/')
  await page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: 'Rules' }).click()
  await expect(page.locator('.rule-list a')).toHaveCount(RULES.length)
  await page.getByLabel('Search the rules').fill('BUS red')
  await expect(page.getByRole('link', { name: 'School buses' })).toBeVisible()
  expect(await page.locator('.rule-list a').count()).toBeLessThan(6)
  await page.getByLabel('Search the rules').fill('zebra unicorn')
  await expect(page.getByRole('status')).toContainText('No rule has all of these words')
  await page.getByLabel('Search the rules').fill('')

  await button(page, 'Start with the first rule').click()
  await expect(title(page)).toHaveText(RULES[0].title)
  await expect(page).toHaveTitle(`${RULES[0].title} | Permit Road Trip`)
  await expect(back(page)).toBeDisabled()
  await button(page, 'Next rule').click()
  await expect(title(page)).toHaveText(RULES[1].title)
  await page.keyboard.press('ArrowRight')
  await expect(title(page)).toHaveText(RULES[2].title)
  await page.keyboard.press('ArrowLeft')
  await expect(title(page)).toHaveText(RULES[1].title)
  await back(page).click()
  await expect(title(page)).toHaveText(RULES[0].title)
  await button(page, 'Next rule').click()
  await expect(title(page)).toHaveText(RULES[1].title)
  /* One step back in the browser is the list, not the page before. */
  await page.goBack()
  await expect(page.getByRole('heading', { level: 1, name: 'Rule book' })).toBeVisible()
  await button(page, `Go on at "${RULES[1].title}"`).click()
  await expect(title(page)).toHaveText(RULES[1].title)

  await page.goto(`/#/rules/${RULES.at(-1)!.id}`)
  await button(page, 'Back to all rules').click()
  await expect(page.locator('.rule-list a')).toHaveCount(RULES.length)
  await page.goto('/#/rules/nonsense')
  await expect(page.locator('.rule-list a')).toHaveCount(RULES.length)
  expect(errors).toEqual([])
})

test('log out and in again from the bar at the top', async ({ page }) => {
  const username = await signIn(page, { ...quiet(), reason: 'Catalina ferry' })
  await page.goto('/#/rules')
  await button(page, 'Log out').click()
  await expect(page.getByText('You are logged out.')).toBeVisible()
  await expect(page).toHaveTitle('Log in | Permit Road Trip')
  await page.reload()
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Log in' }).last().click()
  await expect(page.getByText('Catalina ferry')).toBeVisible()
  await expect(button(page, 'Log out')).toBeVisible()
})

test('without a connection, logging out says why it has to wait', async ({ page, context }) => {
  await signIn(page, quiet())
  await page.goto('/')
  await expect(button(page, 'Log out')).toBeVisible()
  await context.setOffline(true)
  await button(page, 'Log out').click()
  await expect(page.getByRole('dialog', { name: 'You are still logged in' })).toContainText('offline')
  await context.setOffline(false)
  await button(page, 'Try again').click()
  await expect(page.getByText('You are logged out.')).toBeVisible()
})

test('the menu leads to every page, and each has its own title', async ({ page }) => {
  await signIn(page, quiet())
  await page.goto('/')
  await expect(page).toHaveTitle('Permit Road Trip')
  const menu = page.getByRole('navigation', { name: 'Pages' })
  for (const [name, heading, tab] of [['Rules', 'Rule book', 'Rule book'], ['Topics', 'Topics and 20 tests', 'Topics and 20 tests'], ['Exam', 'Practice exam', 'Practice exam'], ['Mistakes', 'Mistakes notebook', 'Mistakes notebook'], ['Progress', 'Your dashboard', 'Your progress']]) {
    await menu.getByRole('link', { name, exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
    await expect(menu.getByRole('link', { name, exact: true })).toHaveAttribute('aria-current', 'page')
    await expect(page).toHaveTitle(`${tab} | Permit Road Trip`)
  }
  await page.getByRole('link', { name: 'Permit Road Trip, home page' }).click()
  await expect(page.locator('.home')).toBeVisible()
})

test('the theme follows the device until you choose, and stays after a reload', async ({ page }) => {
  const look = () => page.evaluate(() => [document.documentElement.dataset.theme, getComputedStyle(document.documentElement).backgroundColor])
  const DARK = ['dark', 'rgb(16, 25, 23)'], LIGHT = ['light', 'rgb(238, 246, 244)']
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/')
  await expect(page.getByLabel('Username')).toBeVisible()
  expect(await look()).toEqual(DARK)
  await button(page, 'Switch to the light theme').click()
  expect(await look()).toEqual(LIGHT)
  await signIn(page, quiet())
  await page.reload()
  await expect(page.locator('.home')).toBeVisible()
  expect(await look()).toEqual(LIGHT)
  await button(page, 'Switch to the dark theme').click()
  expect(await look()).toEqual(DARK)
  await button(page, 'Settings').click()
  await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked()
  await page.getByRole('radio', { name: 'Same as device' }).check()
  await page.emulateMedia({ colorScheme: 'light' })
  await expect.poll(look).toEqual(LIGHT)
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect.poll(look).toEqual(DARK)
})

/** Runs in the page: every piece of text that is hard to read against what is painted behind it. Left out: text on pictures, and the button inside the password box, which lies over the box and not in it. */
const faint = () => {
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  const rgba = (c: string) => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data; return [r, g, b, a / 255] }
  const over = (top: number[], under: number[]) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1)
  const light = (c: number[]) => { const [r, g, b] = c.map((x) => { const v = x / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
  const out = new Set<string>(), walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (walk.nextNode()) {
    const text = walk.currentNode.textContent!.trim(), el = walk.currentNode.parentElement!
    if (!text || el.closest('svg, .stage, .strip, .postcard, .hidden-card, .skip-link, .with-button, noscript, script, style, :disabled, [aria-hidden=true]') || !el.checkVisibility({ visibilityProperty: true })) continue
    const layers: number[][] = []
    for (let e: Element | null = el; e; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); if (c[3]) layers.push(c); if (c[3] === 1) break }
    const behind = layers.reverse().reduce((under, top) => over(top, under), [255, 255, 255, 1]), s = getComputedStyle(el)
    const a = light(over(rgba(s.color), behind)), b = light(behind), ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
    const size = parseFloat(s.fontSize), large = size >= 24 || (size >= 18.6 && Number(s.fontWeight) >= 700)
    if (ratio < (large ? 3 : 4.5)) out.add(`${ratio.toFixed(2)} "${text.slice(0, 40)}" in ${el.className || el.tagName}`)
  }
  return [...out]
}
const missed = { seen: 1, right: 0, wrong: 1, lastRight: false, needsLesson: true, missedOn: '2026-01-01', lastMissedQ: 's-stop-1', lastGiven: 'Anywhere' }
/** Something of everything: known, missed, passed and failed, so every color shows up. */
const busy = () => ({
  ...quiet(), met: true, reason: 'Catalina ferry', concepts: { 's-stop': missed, 's-yield': { seen: 1, right: 1, wrong: 0, lastRight: true, needsLesson: false } },
  bank: { hill: { n: 1, r: 1, ok: true, on: '2026-01-01', q: 'hill.1' }, dip: { n: 1, r: 0, ok: false, on: '2026-01-01', q: 'dip.1' } },
  runs: { 1: { on: '2026-01-01', right: 30, total: 36 }, 2: { on: '2026-01-01', right: 20, total: 36 } },
})
const PARTS = [['', 'rules', 'rules/y-bus', 'topics'], ['topics/warn', 'notebook', 'numbers', 'exam'], ['activity', 'dashboard', 'fix']]
for (const theme of ['light', 'dark'] as const) {
  const calm = (page: Page) => page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
  for (const [i, part] of PARTS.entries()) test(`all text is easy to read in the ${theme} theme, part ${i + 1}`, async ({ page }) => {
    await calm(page)
    await signIn(page, busy())
    for (const h of part) {
      await page.goto(`/#/${h}`)
      await expect(page.locator(h === 'fix' ? '.lesson > header' : '.site-bar')).toBeVisible()
      await expect(page.locator('main h1').first()).toBeVisible()
      await expect(page.locator('.loading')).toHaveCount(0)
      expect(await page.evaluate(faint), h || 'home').toEqual([])
    }
  })
  test(`a revision card is easy to read in the ${theme} theme, and fits a small phone`, async ({ page }) => {
    await calm(page)
    await page.setViewportSize({ width: 320, height: 640 })
    await signIn(page, { ...busy(), session: { kind: 'review', day: 8, rules: RULES.slice(8, 16).map((r) => r.id), items: [], learned: 0, answers: {}, given: {}, idx: 0, leg: 4 } })
    await page.goto('/#/quiz')
    await expect(page.locator('.recap > li')).toHaveCount(4)
    expect(await page.evaluate(faint), 'names').toEqual([])
    /* The way on is in reach without scrolling, before and after the rules are shown. */
    const reach = () => page.locator('.review .go').evaluate((b) => { const { top, bottom } = b.getBoundingClientRect(); return top >= 0 && bottom <= innerHeight })
    expect(await reach(), 'closed').toBe(true)
    await button(page, 'Show the rules').click()
    await expect(page.locator('.recap .points')).toHaveCount(4)
    expect(await reach(), 'open').toBe(true)
    await page.locator('.not-sure').first().click()
    await expect(page.locator('.recap > li').first()).toHaveClass('marked')
    expect(await page.evaluate(faint), 'rules').toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  })
  test(`login, settings and answers are easy to read in the ${theme} theme`, async ({ page }) => {
    await calm(page)
    await page.goto('/')
    await expect(page.getByLabel('Username')).toBeVisible()
    expect(await page.evaluate(faint), 'login').toEqual([])
    await signIn(page, busy())
    await page.reload()
    await button(page, 'Settings').click()
    expect(await page.evaluate(faint), 'settings').toEqual([])
    await button(page, 'Done').click()
    for (const ok of [true, false]) {
      await page.goto('/#/topics')
      await page.getByRole('button', { name: 'Surprise mix' }).click()
      if (!ok) await button(page, 'Start the new one').click()
      await answerQuestion(page, ok)
      expect(await page.evaluate(faint), ok ? 'right answer' : 'wrong answer').toEqual([])
    }
  })
}
