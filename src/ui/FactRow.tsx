import type { ReactNode } from 'react'
import type { Fact } from '../../bank/types.ts'
import { pictureOf, testsAsking } from '../lib/bank'
import { SeeLink } from './bits'
import { VisualView } from './VisualView'
import { Explain } from './Points'

/** One thing the 20 tests ask about: its picture, the rule, and where it comes from. Goes in a list with the class `fact-rows`. */
export const FactRow = ({ f, mark }: { f: Fact; mark?: ReactNode }) => {
  const v = f.questions.map(pictureOf).find((x) => x !== undefined)
  return (
    <li className={v ? 'pictured' : ''}>
      {v && <div className="thumb"><VisualView v={v} /></div>}
      <div>
        <Explain text={f.say} />
        {f.note && <p className="note"><b>Good to know:</b> {f.note}</p>}
        <p className="meta">{mark}<span>Asked in {testsAsking(f)} of 20 tests</span>{f.see ? <SeeLink see={f.see} /> : f.extra && <span>Not in the current handbook</span>}</p>
      </div>
    </li>
  )
}
