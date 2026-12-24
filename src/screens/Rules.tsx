import { useEffect, useMemo, useState } from 'react'
import { CONCEPT, RULES, TOPIC_NAME, rulesIn } from '../data'
import type { Rule, TopicId } from '../data'
import { keys, read, useTrack, write } from '../lib/account'
import type { Account } from '../lib/account'
import type { State } from '../lib/engine'
import type { Go } from '../lib/hooks'
import { plain } from '../lib/points'
import { Back } from '../ui/bits'
import { TeachCard } from '../ui/TeachCard'
import './rules.css'

interface Props {
  /** Empty for the list, or a rule id from #/rules/<id>. */
  part: string
  state: State
  user: Account
  go: Go
  onHome: () => void
}

const TOPICS = Object.keys(TOPIC_NAME) as TopicId[]
const INDEX = RULES.map((r) => ({ r, w: plain([r.title, ...r.points, r.hook, TOPIC_NAME[r.topic]].join(' ')).toLowerCase() }))
/** The rules that have every word of the search in them. */
export const findRules = (search: string): Rule[] => {
  const all = search.toLowerCase().split(/\s+/).filter(Boolean)
  return all.length ? INDEX.filter(({ w }) => all.every((x) => w.includes(x))).map(({ r }) => r) : RULES
}
/** Scoped to the current signed-in user in memory only (never touches localStorage). */
let savedSearch = { user: '', q: '' }
/** Tracks when Reader was opened from the List so "All rules" pops history instead of duplicating #/rules. */
let listEntryId: string | null = null

export const Rules = (p: Props) => (CONCEPT.has(p.part) ? <Reader {...p} /> : <List {...p} />)

const List = ({ state, user, go, onHome }: Props) => {
  const [search, setSearch] = useState(() => (savedSearch.user === user.id ? savedSearch.q : ''))
  const [last] = useState(() => CONCEPT.get(read(keys(user.id).rule) ?? ''))
  const found = useMemo(() => findRules(search), [search])
  useEffect(() => { listEntryId = null }, [])
  const onSearch = (q: string) => { savedSearch = { user: user.id, q }; setSearch(q) }
  const openFromList = (id: string) => { listEntryId = id; go('rules', false, id) }
  const known = (r: Rule) => { const c = state.concepts[r.id]; return c?.needsLesson ? 'To fix' : c?.lastRight ? 'Known' : '' }
  return (
    <main className="page rules-page">
      <Back onClick={onHome} />
      <h1>Rule book</h1>
      <p>All {RULES.length} rules of the seven-day plan in short bullet points. Read them in order, or look one up.</p>
      <div className="actions">
        <button type="button" className="go" onClick={() => openFromList((last ?? RULES[0]).id)}>{last ? `Go on at "${last.title}"` : 'Start with the first rule'}</button>
        {last && <button type="button" className="quiet" onClick={() => openFromList(RULES[0].id)}>Start from the first rule</button>}
      </div>
      <label className="search">Search the rules<input type="search" name="search" autoComplete="off" value={search} placeholder="school bus, 100 feet, red arrow" onChange={(e) => onSearch(e.target.value)} /></label>
      <p className="found" role="status">{search.trim() && (found.length ? `${found.length} ${found.length === 1 ? 'rule' : 'rules'} found` : 'No rule has all of these words. Try fewer or shorter ones.')}</p>
      {TOPICS.map((t) => {
        const all = rulesIn(t), here = found.filter((r) => r.topic === t)
        return here.length > 0 && (
          <section key={t}>
            <h2>{TOPIC_NAME[t]}</h2>
            <p>{all.filter((r) => known(r) === 'Known').length} of {all.length} known</p>
            <ul className="rule-list">{here.map((r) => { const k = known(r); return <li key={r.id}><a href={`#/rules/${r.id}`} onClick={() => { listEntryId = r.id }}>{r.title}</a>{k && <span className={k === 'Known' ? 'known' : 'missed'}>{k}</span>}</li> })}</ul>
          </section>
        )
      })}
    </main>
  )
}

/** One rule at a time, with "Back" and "Next". */
const Reader = ({ part: id, user, go }: Props) => {
  const track = useTrack()
  useEffect(() => { track('rule_opened', { rule: id }); write(keys(user.id).rule, id) }, [id]) // eslint-disable-line
  const at = RULES.findIndex((r) => r.id === id), last = at === RULES.length - 1
  /* Turning pages does not pile up in the browser's history, so its own back button returns to the list. */
  const open = (i: number) => { const nextId = RULES[i].id; if (listEntryId === id) listEntryId = nextId; go('rules', true, nextId) }
  const backToList = () => {
    if (listEntryId === id) { listEntryId = null; history.back() }
    else { listEntryId = null; go('rules', true) }
  }
  return (
    <main className="rule-reader">
      <div className="reader-top">
        <Back onClick={backToList}>All rules</Back>
        <span>{TOPIC_NAME[RULES[at].topic]}</span>
      </div>
      <progress max={RULES.length} value={at + 1} aria-label="Place in the rule book" />
      <TeachCard key={id} id={id} place={`Rule ${at + 1} of ${RULES.length}`} button={last ? 'Back to all rules' : 'Next rule'} onBack={at ? () => open(at - 1) : null} onNext={() => (last ? backToList() : open(at + 1))} />
    </main>
  )
}
