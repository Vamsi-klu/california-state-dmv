import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { freshState } from '../src/lib/engine'
import { PASSWORD, bank, problems, signIn } from './helpers'

/* What the app reports to Vercel's page counter. Here the counter is an empty file, so all of it stays in the queue. */

const met = { ...freshState(), sound: false, met: true }
const views = (page: Page) => page.evaluate(() => (window.vaq ?? []).flatMap(([what, view]) => (what === 'pageview' ? [(view as { path: string }).path] : [])))
const visit = (page: Page, hash: string) => page.evaluate((h) => { location.hash = h }, hash)

test('every page is counted once, under its own name', async ({ page }) => {
  const errors = problems(page), topic = `/topics/${bank.topics[0].id}`
  const seen: string[] = []
  const then = async (path: string) => { seen.push(path); await expect.poll(() => views(page)).toEqual(seen) }
  await signIn(page, met)
  /* There is no result to show, so this opens the home page. */
  await page.goto('/#/result')
  await then('/')
  await page.getByRole('link', { name: 'Look at the topics' }).click()
  await then('/topics')
  await page.locator('.exits a').first().click()
  await then(topic)
  await page.getByRole('button', { name: 'Topics' }).click()
  await then('/topics')
  await page.goBack()
  await then(topic)
  /* Nobody's typing is passed on. */
  await visit(page, '#/topics/my-name')
  await then('/topics')
  await visit(page, '#/my-name')
  await then('/')
  /* No drill is open, so this ends on the topics. */
  await visit(page, '#/drill')
  await then('/topics')
  expect(await page.evaluate(() => window.vaq!.flatMap(([what, view]) => (what === 'pageview' ? [(view as { route: string }).route] : [])))).toEqual(seen.map((p) => (p === topic ? '/topics/[topic]' : p)))
  /* Vercel's script gets the cleaner, and does not count anything by itself. */
  expect(await page.evaluate(() => (window.vaq!.find(([what]) => what === 'beforeSend')?.[1] as ((e: object) => { url: string }) | undefined)?.({ url: 'https://trip.test/?gclid=7#/my-name' }).url)).toBe('https://trip.test/')
  await expect(page.locator('script[src="/_vercel/insights/script.js"]')).toHaveAttribute('data-disable-auto-track', '1')
  expect(errors).toEqual([])
})

test('the login page is counted too', async ({ page }) => {
  const username = await signIn(page, met)
  await page.context().clearCookies()
  await page.goto('/')
  await expect.poll(() => views(page)).toEqual(['/login'])
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
  await expect.poll(() => views(page)).toEqual(['/login', '/'])
})

test('nothing is counted while measuring is paused', async ({ page }) => {
  await signIn(page, met)
  await page.goto('/#/dashboard')
  await page.getByRole('button', { name: 'Pause measuring' }).click()
  await visit(page, '#/topics')
  await expect(page.getByRole('heading', { level: 1, name: 'Topics and 20 tests' })).toBeVisible()
  expect(await views(page)).toEqual(['/dashboard'])
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Topics and 20 tests' })).toBeVisible()
  expect(await page.evaluate(() => window.vaq)).toBeUndefined()
  await visit(page, '#/dashboard')
  await page.getByRole('button', { name: 'Start measuring again' }).click()
  await visit(page, '#/numbers')
  await expect.poll(() => views(page)).toEqual(['/dashboard', '/numbers'])
})
