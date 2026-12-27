import type { BrowserContext, Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { answer, freshState, rulesForDay, startTest } from '../src/lib/engine'
import { PASSWORD, answerQuestion, ownAddress, problems, signIn } from './helpers'

/* What can go wrong around the edges: two people in one browser, two tabs, files or requests that do not come through, storage that is off. */

const met = (x = {}) => ({ ...freshState(), met: true, ...x })
const base = () => test.info().project.use.baseURL!
const csv = async (c: BrowserContext) => { const r = await c.request.get(`${base()}/api/signals`); expect(r.status()).toBe(200); return (await r.text()).trim().split('\r\n').slice(1) }
const logged = async (c: BrowserContext) => ((await (await c.request.get(`${base()}/api/activity?show=practice`)).json()).events as { type: string; data: Record<string, unknown> }[]).filter((e) => e.type === 'answer')
const settings = (page: Page) => page.getByRole('button', { name: /settings/i }).click()
const logOut = async (page: Page) => { await settings(page); await page.getByRole('dialog').getByRole('button', { name: 'Log out', exact: true }).click() }
const logIn = async (page: Page, username: string) => {
  await page.getByLabel('Username').fill(username); await page.locator('#password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Log in', exact: true }).last().click()
  await expect(page.getByRole('button', { name: /settings/i })).toBeVisible()
}
/** Answers what the instructor asks, and stays on the explanation. */
const drive = async (page: Page, ok = true) => {
  await page.locator('[data-q], .teach').first().waitFor()
  const look = page.getByRole('button', { name: 'Got it, test me' })
  if (await look.isVisible()) await look.click()
  return answerQuestion(page, ok)
}
const next = async (page: Page) => { await page.locator('.feedback .go').click(); await expect(page.locator('.feedback')).toHaveCount(0) }

test('after someone else logs in, an old tab lets go and mixes nothing up', async ({ page, browser }) => {
  const other = await browser.newContext(), bens = await other.newPage()
  const ben = await signIn(bens, met())
  await signIn(page, met())
  await page.goto('/#/drive')
  await drive(page)
  const home = page.context()
  await expect.poll(async () => (await csv(home)).length).toBe(1)
  /* Logged out in a second tab. The first one hears of it. */
  const second = await home.newPage()
  await second.goto('/')
  await logOut(second)
  await expect(page.getByLabel('Username')).toBeVisible()
  await logIn(second, ben)
  await second.goto('/#/drive')
  await drive(second)
  await expect.poll(async () => (await csv(other)).length).toBe(1)
  await expect(page.getByLabel('Username')).toBeVisible()
  await expect(second.locator('.feedback')).toBeVisible()
  /* One person's things are left in this browser, not two. */
  const people = await second.evaluate(() => new Set(Object.keys(localStorage).flatMap((k) => /^trip:([0-9a-f-]{36}):/.exec(k)?.[1] ?? [])).size)
  expect(people).toBe(1)
  await other.close()
})

test('logging out waits for answers that could not be sent yet', async ({ page }) => {
  const username = await signIn(page, met())
  await page.route('**/api/learn', (r) => (r.request().method() === 'POST' ? r.fulfill({ status: 503, contentType: 'text/html', body: '<!DOCTYPE html><title>busy</title>' }) : r.continue()))
  await page.goto('/#/drive')
  for (let i = 0; i < 2; i++) { await drive(page); await next(page) }
  await page.getByRole('button', { name: 'Stop' }).click()
  await logOut(page)
  await expect(page.getByText('some progress is not saved yet')).toBeVisible({ timeout: 15_000 })
  await page.unroute('**/api/learn')
  await page.getByRole('dialog').getByRole('button', { name: 'Log out', exact: true }).click()
  await logIn(page, username)
  expect(await csv(page.context())).toHaveLength(2)
})

test('while measuring is paused, no time is kept anywhere', async ({ page }) => {
  await signIn(page, met({ signals: 'off' }))
  await page.goto('/#/drive')
  await drive(page); await next(page)
  await expect.poll(async () => (await logged(page.context())).length).toBe(1)
  expect((await logged(page.context()))[0].data).toMatchObject({ ok: true, where: 'drive' })
  expect((await logged(page.context()))[0].data.ms).toBeUndefined()
  await page.goto('/#/activity')
  await expect(page.locator('main')).toContainText('Right:')
  await expect(page.locator('main')).not.toContainText('object Object')
})

test('a screen that cannot be loaded says so, and comes back', async ({ page }) => {
  await signIn(page, met())
  let broken = true
  await page.route(/assets\/(Drive|Dashboard)-.*\.js|screens\/(Drive|Dashboard)\.tsx/, (r) => (broken ? r.abort() : r.continue()))
  await page.goto('/#/dashboard')
  await expect(page.getByRole('button', { name: 'Reload' })).toBeVisible({ timeout: 15_000 })
  await page.getByRole('button', { name: 'Home' }).click()
  await expect(page.getByRole('button', { name: /settings/i })).toBeVisible()
  broken = false
  await page.goto('/#/dashboard')
  const reload = page.getByRole('button', { name: 'Reload' })
  await expect(reload.or(page.getByRole('heading', { name: 'No forecast yet' }))).toBeVisible()
  if (await reload.isVisible()) await reload.click()
  await expect(page.getByRole('heading', { name: 'No forecast yet' })).toBeVisible()
})

test('"I guessed" still works after everything was erased on another device', async ({ page }) => {
  const errors = problems(page)
  await signIn(page, met())
  await page.goto('/#/drive')
  for (let i = 0; i < 2; i++) { await drive(page); if (!i) await next(page) }
  await expect.poll(async () => (await csv(page.context())).length).toBe(2)
  expect((await page.context().request.post(`${base()}/api/forget`, { data: {}, headers: { origin: base() } })).status()).toBe(200)
  const since = () => page.evaluate(() => { const { id } = JSON.parse(localStorage.getItem('trip:who')!); return (JSON.parse(localStorage.getItem(`trip:${id}:mind`) ?? '{}') as { since?: string }).since ?? null })
  await expect.poll(since, { timeout: 25_000 }).not.toBeNull()
  const guess = page.getByRole('button', { name: 'I guessed' })
  if (await guess.isVisible()) await guess.click()
  await next(page)
  await drive(page); await next(page)
  await expect.poll(async () => (await csv(page.context())).length, { timeout: 15_000 }).toBe(1)
  expect(errors).toEqual([])
})

test('two tabs count together', async ({ page }) => {
  await signIn(page, met())
  const second = await page.context().newPage()
  await page.goto('/#/drive'); await second.goto('/#/drive')
  for (const p of [page, second, page, second, second]) { await drive(p); await next(p) }
  await expect.poll(async () => (await csv(page.context())).length).toBe(5)
  await page.goto('/#/dashboard'); await second.goto('/#/dashboard')
  for (const p of [page, second]) await expect(p.locator('main')).toContainText(/from 5 answers/)
})

test('closing the practice exam leaves alone a day that was opened in the other tab', async ({ page }) => {
  await signIn(page, answer(startTest(met(), '2026-12-22'), true, '2026-12-22'))
  await page.goto('/')
  await page.getByRole('button', { name: 'Drop it' }).click()
  await expect(page.getByRole('dialog')).toContainText('Close the practice exam?')
  const second = await page.context().newPage()
  await second.goto('/')
  await second.getByRole('button', { name: 'Drop it' }).click()
  await second.getByRole('dialog').getByRole('button', { name: 'Close it' }).click()
  await second.getByRole('button', { name: 'Start day 1' }).click()
  await expect(second.locator('.teach')).toBeVisible()
  /* The first tab still asks about an exam that is gone. */
  await page.getByRole('dialog').getByRole('button', { name: 'Close it' }).click()
  await expect(page.getByText(`${rulesForDay(1).length} rules left today`)).toBeVisible()
  await expect(second.locator('.teach')).toBeVisible()
})

test('works when the browser refuses to store anything', async ({ page }) => {
  await page.addInitScript(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError') } })
  await ownAddress(page)
  await signIn(page, met())
  await page.goto('/#/drive')
  for (let i = 0; i < 2; i++) { await drive(page); await next(page) }
  await expect.poll(async () => (await csv(page.context())).length).toBe(2)
  await expect.poll(async () => (await logged(page.context())).length).toBe(2)
  /* Nothing was kept here, so all of it has to come from the server. */
  await page.goto('/#/'); await page.reload()
  await page.goto('/#/dashboard')
  await expect(page.locator('main')).toContainText(/from 2 answers/)
})
