import { describe, expect, it } from 'vitest'
import { QUESTION, RULES } from '../src/data'
import { advance, answer, freshState, markStudied, shownBefore, startDay, studyCard } from '../src/lib/engine'
import { plain, sentences } from '../src/lib/points'
import { mistakesText } from '../src/lib/share'
import { findRules } from '../src/screens/Rules'

const today = '2026-12-22'

describe('what a study session has shown', () => {
  it('is every card and question before this one, in the order they came', () => {
    let s = startDay(freshState(), 1, today)
    const seen: string[] = []
    for (let i = 0; i < 24; i++) {
      const ses = s.session!, card = studyCard(ses)
      expect(shownBefore(ses).map((x) => ('rule' in x ? x.rule : ses.items[x.at]))).toEqual(seen)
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
})
