import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { QUESTION, RULES } from '../src/data'
import { advance, answer, freshState, markStudied, shownBefore, startDay, studyCard } from '../src/lib/engine'
import { plain, sentences } from '../src/lib/points'
import { mistakesText } from '../src/lib/share'
import { Lesson } from '../src/screens/Lesson'
import { Result } from '../src/screens/Result'
import { Rules, findRules } from '../src/screens/Rules'
import { CodeBox } from '../src/ui/bits'

const today = '2026-12-22'

describe('what a study session has shown', () => {
  it('is every card and question before this one, in the order they came', () => {
    let s = startDay(freshState(), 1, today)
    const seen: string[] = []
    for (let i = 0; i < 24; i++) {
      const ses = s.session!, card = studyCard(ses)
      expect(shownBefore(ses).map((x) => ('rule' in x ? x.rule : 'at' in x ? ses.items[x.at] : x.card))).toEqual(seen)
      if (card) { seen.push(card.rule); s = markStudied(s, today) } else { seen.push(ses.items[ses.idx]); s = advance(answer(s, i % 2 === 0, today, 'x')) }
    }
    expect(seen).toHaveLength(24)
    expect(seen.slice(0, 4)).toEqual(s.session!.rules!.slice(0, 4))
    expect(seen.slice(4, 8).every((id) => QUESTION.has(id))).toBe(true)
  })
  it('is only questions for a session saved before there were cards', () => {
    const { rules: _, learned: __, ...old } = startDay(freshState(), 1, today).session!
    expect(shownBefore({ ...old, idx: 3 })).toEqual([{ at: 0 }, { at: 1 }, { at: 2 }])
  })
})

describe('bullet points', () => {
  it('cut an explanation into its sentences', () => {
    expect(sentences('Stop first. Then go!')).toEqual(['Stop first', 'Then go!'])
    expect(sentences('Missed your exit? Go around again.')).toEqual(['Missed your exit? Go around again'])
    expect(sentences('The limit is 0.08%. 0.01% counts under 21.')).toEqual(['The limit is 0.08%', '0.01% counts under 21'])
    expect(sentences('Start before 4:30 p.m. at an office.')).toEqual(['Start before 4:30 p.m. at an office'])
  })
  it('are copied without the marks for bold', () => {
    const text = mistakesText(RULES.map((r) => r.id))
    expect(text).not.toContain('**')
    expect(text).toContain(plain(RULES[0].points[0]))
  })
})

describe('the search in the rule book', () => {
  it('needs every word, in any order and case', () => {
    expect(findRules('')).toHaveLength(RULES.length)
    expect(findRules('BUS school').map((r) => r.id)).toContain('y-bus')
    expect(findRules('hydrant 15').map((r) => r.id)).toEqual(['p-hydrant'])
    expect(findRules('bus unicorn')).toEqual([])
  })
  it('remounts TeachCard with key={id} and focuses headings on rule turns, coaching done, and results', () => {
    const src = readFileSync('src/screens/Rules.tsx', 'utf8')
    expect(src).toContain('<TeachCard key={id}')

    const user = { id: 'u1', username: 'alex' }
    const r0 = renderToStaticMarkup(createElement(Rules, { part: RULES[0].id, state: freshState(), user, go: () => {}, onHome: () => {} }))
    const r1 = renderToStaticMarkup(createElement(Rules, { part: RULES[1].id, state: freshState(), user, go: () => {}, onHome: () => {} }))
    expect(r0).toContain(`Rule 1 of ${RULES.length}`)
    expect(r0).toContain('<h1 tabindex="-1">')
    expect(r1).toContain(`Rule 2 of ${RULES.length}`)

    const doneHtml = renderToStaticMarkup(createElement(Lesson, { ids: [], concepts: {}, pick: () => QUESTION.values().next().value!, onProve: () => {}, done: { label: 'Back home', go: () => {} }, onMore: () => {}, onLeave: () => {} }))
    expect(doneHtml).toContain('<h1 tabindex="-1">Nothing to fix</h1>')

    const ses = startDay(freshState(), 1, today).session!
    const resultHtml = renderToStaticMarkup(createElement(Result, { session: ses, waiting: 0, onCoach: () => {}, onHome: () => {} }))
    expect(resultHtml).toContain('<h1 tabindex="-1">Day 1 done</h1>')

    const codeHtml = renderToStaticMarkup(createElement(CodeBox, { code: 'AAAA-BBBB-CCCC-DDDD-EEEE' }))
    expect(codeHtml).toContain('<output>AAAA-BBBB-CCCC-DDDD-EEEE</output>')
    expect(codeHtml).toContain('role="status"')
  })
})
