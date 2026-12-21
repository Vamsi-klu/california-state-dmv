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
    case 'dial': {
      const target = ok ? q.answer : q.alts[0]
      const slider = card.getByRole('slider')
      await slider.fill(String(target))
      await card.getByRole('button', { name: /^Lock in/ }).click(); break
    }
    case 'order': {
      const steps = ok ? q.steps : [...q.steps].reverse()
      for (const s of steps) await card.getByRole('button', { name: s }).click()
      await card.getByRole('button', { name: 'Check my order' }).click(); break
    }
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
  const box = page.locator('.feedback')
  await expect(box).toHaveClass(ok ? /ok/ : /miss/)
  return q
}

/** Plays from the current question to the end of the day. `right` decides each answer. */
export const playDay = async (page: Page, right: (i: number) => boolean) => {
  const missed: string[] = []
  for (let i = 0; i < 16; i++) {
    const q = await answerQuestion(page, right(i))
    if (!right(i)) missed.push(q.concept)
    await page.locator('.feedback .go').click()
    if (i < 15) {
      const rest = page.getByRole('button', { name: 'Keep driving' })
      await expect(rest.or(page.locator(`[data-q]:not([data-q="${q.id}"])`)).first()).toBeVisible()
      if (await rest.isVisible()) await rest.click()
    }
  }
  await expect(page.getByRole('heading', { level: 1, name: /^Day \d done$/ })).toBeVisible()
  return missed
}
export const at = (iso: string) => new Date(`${iso}T18:00:00-08:00`)
