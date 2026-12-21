import type { Page } from '@playwright/test'
import { expect } from '@playwright/test'
import { QUESTION } from '../src/data'
import type { Question } from '../src/data'
import { choicesFor } from '../src/lib/engine'

export const currentQuestion = async (page: Page): Promise<Question> => QUESTION.get((await page.locator('[data-q]').getAttribute('data-q'))!)!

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
