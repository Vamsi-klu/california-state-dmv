import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { BANK } from '../bank/index.ts'
import type { Fact } from '../bank/types.ts'
import type { Forecast } from '../src/brain/brain.ts'
import { newMind } from '../src/brain/mind.ts'
import { CONCEPT, QUESTIONS } from '../src/data'
import type { Question } from '../src/data'
import { indexBank } from '../src/lib/bank'
import { answerText, visualText } from '../src/lib/engine'
import type { Pick } from '../src/lib/instructor'
import { Inside, Outlook, Shift, shouldRest, why } from '../src/screens/Drive'
import { Feedback } from '../src/ui/Feedback'
import { QuestionCard } from '../src/ui/QuestionCard'

const text = (html: string) => html.replace(/<[^>]+>/g, '').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&')

describe('the chance to pass at a rest stop', () => {
  const at = (pass: number): Forecast => ({ pass, low: pass - 0.1, high: pass + 0.1, score: 20, scoreLow: 15, scoreHigh: 25, tests: [] })
  const say = (n: number, pass: number, before?: number, when = 'in a week') => text(renderToStaticMarkup(createElement(Outlook, { now: at(pass), before, n, when })))
  it('is an early guess with its number before 20 answers', () => {
    expect(say(10, 0.28)).toBe('Early guess: 28% to pass in a week. 10 more answers make it solid.')
    expect(say(19, 0.301, undefined, 'tomorrow')).toBe('Early guess: 30% to pass tomorrow. 1 more answer makes it solid.')
    expect(say(12, 0.004, undefined, 'on test day')).toBe('Early guess: under 1% to pass on test day. 8 more answers make it solid.')
  })
  it('does not compare early guesses', () => expect(say(18, 0.4, 0.3)).not.toContain('since the last stop'))
  it('is solid from 20 answers on', () => {
    expect(say(20, 0.31)).toBe('Your chance to pass in a week is about 31%. Most likely between 21% and 41% if you stopped practicing now.')
  })
  it('names a change only against a number that an earlier stop showed', () => {
    expect(say(30, 0.31)).not.toContain('since the last stop')
    expect(say(30, 0.31, 0.28)).toContain('about 31%, 3 points up since the last stop.')
    expect(say(30, 0.27, 0.28)).toContain('about 27%, 1 point down since the last stop.')
    expect(say(30, 0.284, 0.281)).not.toContain('since the last stop')
  })
})

describe('why a question was chosen', () => {
  it('calls the weakest topic what it is', () => {
    const bank = indexBank(BANK), mind = newMind(bank), unit = 0, topic = bank.topics[mind.course.units[unit].topic].name
    const said = () => why({ move: 'weak', d: { unit } } as Pick, mind, bank)
    /* Nobody is weak at something they have not tried. */
    expect(said()).toBe(`${topic} is new to you, and it looks like your hardest topic.`)
    const same = mind.course.units.findIndex((x, j) => j !== unit && x.topic === mind.course.units[unit].topic)
    mind.brain.traces[same] = {} as (typeof mind.brain.traces)[number]
    expect(said()).toBe(`${topic} is your weakest topic right now.`)
  })
})

describe('what one answer changed', () => {
  const say = (before: number, now: number) => text(renderToStaticMarkup(createElement(Shift, { when: 'in a week', before, now, ok: false })))
  it('names both numbers, or one when it stayed the same', () => {
    expect(say(0.4, 0.56)).toBe('Chance that you know this in a week: 40% before, 56% now.')
    expect(say(0.438, 0.441)).toBe('Chance that you know this in a week: still 44%.')
  })
})

describe('the panel after an answer', () => {
  const facts = BANK.facts as Fact[]
  const asked = facts.flatMap((fact) => fact.questions.map((q) => ({ q, fact }))) as { q: Question; fact: Fact }[]
  const of = (kind: Question['kind']) => asked.find((x) => x.q.kind === kind)!
  const panel = (x: { q: Question; fact?: Fact }, ok: boolean, given?: string) => text(renderToStaticMarkup(createElement(Feedback, { ...x, ok, given, next: 'Next', onNext: () => {} })))
  it('names the answer picked and the right one after a miss', () => {
    const x = of('mc'), q = x.q as Extract<Question, { kind: 'mc' }>
    expect(panel(x, false, q.a[1])).toContain(`You picked: ${q.a[1]}Right answer: ${q.a[0]}`)
  })
  it('names only the right one when the answer picked is unknown', () => {
    for (const kind of ['mc', 'verdict', 'dial', 'tap', 'wheels'] as const) {
      const x = of(kind)
      expect(panel(x, false), kind).toContain(`Right answer: ${answerText(x.q)}`)
      expect(panel(x, false), kind).not.toContain('You picked')
    }
  })
  it('points at the picture when the answers are pictures', () => {
    const x = of('pick'), q = x.q as Extract<Question, { kind: 'pick' }>
    expect(panel(x, false, visualText(q.options[1]))).toContain(`You picked: ${visualText(q.options[1])}Right answer: the one shown here`)
  })
  it('leaves both out for steps, which show their right order themselves', () => {
    const said = panel(of('order'), false, 'Something')
    expect(said).not.toContain('You picked')
    expect(said).not.toContain('Right answer')
  })
  it('names neither after a right answer', () => {
    const x = of('mc')
    expect(panel(x, true, answerText(x.q))).not.toMatch(/You picked|Right answer/)
  })
  it('works for the questions of the week too', () => {
    const q = QUESTIONS.find((x) => x.kind === 'mc') as Extract<Question, { kind: 'mc' }>
    expect(panel({ q }, false, q.a[2])).toContain(`You picked: ${q.a[2]}Right answer: ${q.a[0]}`)
    expect(panel({ q }, false, q.a[2])).toContain(CONCEPT.get(q.concept)!.hook)
  })
  it('links the feedback body to the Next button for screen readers', () => {
    const q = QUESTIONS.find((x) => x.kind === 'mc')!
    const html = renderToStaticMarkup(createElement(Feedback, { q, ok: false, given: 'Wrong', next: 'Next', onNext: () => {} }))
    expect(html).toContain('id="feedback-body"')
    expect(html).toContain('aria-describedby="feedback-body"')
  })
})

describe('a question card after a reload', () => {
  const show = (q: Question, result?: boolean) => renderToStaticMarkup(createElement(QuestionCard, { q, onAnswer: () => {}, result }))
  const dial = (BANK.facts as Fact[]).flatMap((f) => f.questions as Question[]).find((q) => q.kind === 'dial')!
  it('labels the right number after a miss, and does not call it wrong', () => {
    const html = show(dial, false)
    expect(text(html)).toContain('Right answer')
    expect(html).not.toMatch(/class="[^"]*\bbad\b/)
    expect(text(show(dial, true))).not.toContain('Right answer')
    expect(text(show(dial))).not.toContain('Right answer')
  })
  it('includes the unit inside the dial output for screen readers', () => {
    const html = show(dial, true)
    const out = html.match(/<output>(.*?)<\/output>/)?.[1] ?? ''
    expect(text(out)).toContain(dial.unit)
  })
})

describe('drive rest stop & paused measuring', () => {
  it('triggers a rest stop label on full leg or fatigue after 5 answers', () => {
    expect(shouldRest(9, false)).toBe(false)
    expect(shouldRest(10, false)).toBe(true)
    expect(shouldRest(4, true)).toBe(false)
    expect(shouldRest(5, true)).toBe(true)
    expect(shouldRest(7, true)).toBe(true)
  })
  it('hides timing details in Inside when measuring is paused', () => {
    const bank = indexBank(BANK), mind = newMind(bank)
    const step = { units: [0], ok: true, p: 0.7, said: { memory: 0.7, skill: 0.7, regression: 0.7, network: 0.7 }, before: 0.6, given: 0.8, after: 0.8, gain: 0.01, z: -0.2 }
    const pick = { d: { unit: 0, move: 0, offers: [1, 1, 0, 0, 0, 0, 0, 0], values: [1, 0.5, 0, 0, 0, 0, 0, 0], trial: false }, move: 'repair', q: bank.facts[0].questions[0], fact: bank.facts[0], taught: false } as unknown as Pick
    const measured = { ms: 4200, how: { first: 1200, switches: 1, looks: 2, away: 0, idle: 1000, scrolls: 0, input: 'mouse' as const, trace: [] } }

    const active = renderToStaticMarkup(createElement(Inside, { open: true, onToggle: () => {}, step, measured, paused: false, pick, mind }))
    expect(active).toContain('Time to answer')
    expect(active).toContain('4.2 seconds')
    expect(active).toContain('First move after')

    const paused = renderToStaticMarkup(createElement(Inside, { open: true, onToggle: () => {}, step, measured: undefined, paused: true, pick, mind }))
    expect(paused).toContain('Measuring is paused, so timing and changes of mind were not recorded.')
    expect(paused).not.toContain('Time to answer')
    expect(paused).not.toContain('First move after')
    expect(paused).toContain('What the models expected')
    expect(paused).toContain('Why this strategy')
  })
})
