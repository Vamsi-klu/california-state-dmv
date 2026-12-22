import { sentences } from '../lib/points'

const Bold = ({ text }: { text: string }) => text.split('**').map((t, i) => (i % 2 ? <strong key={i}>{t}</strong> : t))

/** What a rule says, as a list that can be read at a glance. */
export const Points = ({ of }: { of: string[] }) => (
  <ul className="points">{of.map((p) => <li key={p}><span><Bold text={p} /></span></li>)}</ul>
)

/** An explanation, one bullet point per sentence. */
export const Explain = ({ text }: { text: string }) => <Points of={sentences(text)} />
