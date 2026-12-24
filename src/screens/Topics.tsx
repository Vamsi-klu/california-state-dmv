import { useEffect } from 'react'
import type { BankTopic } from '../../bank/types.ts'
import { SHORT, TESTS, TEST_LEN, factsIn, missedDrill, missedFacts, mixDrill, mostAsked, playable, standing, tally, testDrill, testPage, topDrill, topicDrill } from '../lib/bank'
import type { Drill, Loaded, Standing } from '../lib/bank'
import { EXAM_PASS } from '../lib/engine'
import type { State } from '../lib/engine'
import { Back } from '../ui/bits'
import { FactRow } from '../ui/FactRow'
import './topics.css'

export interface TopicsProps {
  /** Empty for the overview, or a topic id from #/topics/<id>. */
  part: string
  /** Missing while it loads. `error` says why it could not. */
  bank?: Loaded
  error?: string
  onRetry: () => void
  state: State
  today: string
  onStart: (d: Drill) => void
  /** Back to the drill that is still open. */
  onResume: () => void
  onDrop: () => void
  onHome: () => void
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** Shown while the questions load, or when they could not. */
export const NoBank = ({ error, onRetry, onBack, back = 'Home' }: { error?: string; onRetry: () => void; onBack: () => void; back?: string }) => (
  <main className="page">
    <Back onClick={onBack}>{back}</Back>
    {error ? <><h1>The questions did not load</h1><p className="alert" role="alert">{error}</p><div className="actions"><button type="button" className="go" onClick={onRetry}>Try again</button></div></> : <p className="loading" role="status">Loading the questions</p>}
  </main>
)

export const Topics = (p: TopicsProps) => {
  const { bank, part, onHome } = p
  /* The questions can change under an open drill. One that points at a question that is gone cannot be played. */
  const stale = !!bank && !!p.state.drill && !playable(bank, p.state.drill)
  const { onDrop } = p
  useEffect(() => { if (stale) onDrop() }, [stale]) // eslint-disable-line
  if (!bank) return <NoBank error={p.error} onRetry={p.onRetry} onBack={onHome} />
  const topic = bank.topics.find((t) => t.id === part)
  const open = stale ? undefined : p.state.drill
  return topic ? <TopicPage {...p} bank={bank} topic={topic} open={open} /> : <Overview {...p} bank={bank} open={open} />
}

type Ready = TopicsProps & { bank: Loaded; /** The drill in progress, if it can still be played. */ open?: Drill }
/** The page address is taken by the screens, so links inside a page scroll and move focus by hand. */
const jump = (id: string) => {
  const el = document.getElementById(id)
  if (!el) return
  const calm = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
  el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' })
  el.focus({ preventScroll: true })
}

/** Known, to fix and new, as one bar. The words next to it say the same. */
const Bar = ({ known, missed, of }: { known: number; missed: number; of: number }) => (
  <i className="know-bar" aria-hidden="true"><b style={{ width: `${(known / of) * 100}%` }} /><b className="fix" style={{ width: `${(missed / of) * 100}%` }} /></i>
)

const Overview = ({ bank, state, open, onStart, onResume, onDrop, onHome }: Ready) => {
  const missed = missedFacts(bank, state).length
  const all = bank.facts.reduce((n, f) => n + f.from.length, 0)
  return (
    <main className="page topics-page">
      <Back onClick={onHome} />
      <h1>Topics and 20 tests</h1>
      <p>These are the questions from 20 California practice tests, reworded, with the answers checked against the California handbook.</p>
      <div className="jump"><button type="button" className="quiet" onClick={() => jump('all-topics')}>See the {bank.topics.length} topics</button><button type="button" className="quiet" onClick={() => jump('all-tests')}>See the {TESTS.length} tests</button></div>

      {open && (
        <section className="open-drill" aria-label="Still open">
          <div><h2>{open.name}</h2><p>{open.marks.length ? `${open.marks.length} of ${open.items.length} answered. Your place is saved until you start something else.` : 'Ready when you are.'}</p></div>
          <div className="actions"><button type="button" className="go" onClick={onResume}>Keep going</button><button type="button" className="quiet" onClick={onDrop}>Drop it</button></div>
        </section>
      )}

      <section>
        <h2>Quick starts</h2>
        <div className="quick">
          <button type="button" onClick={() => onStart(topDrill(bank, state))}><b>Most asked</b><span>{SHORT} things that come up in the most tests</span></button>
          <button type="button" className="fix" disabled={!missed} onClick={() => onStart(missedDrill(bank, state))}><b>What you missed</b><span>{missed ? `${missed} to fix` : 'Nothing to fix right now'}</span></button>
          <button type="button" className="mix" onClick={() => onStart(mixDrill(bank, state))}><b>Surprise mix</b><span>{SHORT} questions, {SHORT} topics</span></button>
        </div>
      </section>

      <section id="all-topics" tabIndex={-1}>
        <h2>{bank.topics.length} topics</h2>
        <ol className="exits">
          {bank.topics.map((t, i) => {
            const facts = factsIn(bank, t.id)
            const k = tally(state, facts)
            const asked = facts.reduce((n, f) => n + f.from.length, 0)
            return (
              <li key={t.id}>
                <a href={`#/topics/${t.id}`}>
                  <span className="exit-no" aria-hidden="true">{i + 1}</span>
                  <span className="exit-name"><b>{t.name}</b><span>{t.blurb}</span></span>
                  <span className="exit-know"><b>{k.known} of {facts.length} known</b>{k.missed > 0 && <em>{k.missed} to fix</em>}</span>
                  <Bar known={k.known} missed={k.missed} of={facts.length} />
                  <span className="exit-worth">{asked} of {all} test questions</span>
                </a>
              </li>
            )
          })}
        </ol>
      </section>

      <section id="all-tests" tabIndex={-1}>
        <h2>The {TESTS.length} practice tests</h2>
        <p>{TEST_LEN} questions each, {EXAM_PASS} to pass. You see the answer after every question.</p>
        <ol className="shields">
          {TESTS.map((n) => {
            const r = state.runs?.[n]
            const look = !r ? '' : r.right >= EXAM_PASS ? 'passed' : 'failed'
            const half = open?.key === `test-${n}` && open.marks.length > 0
            return (
              <li key={n}>
                <button type="button" onClick={() => (half ? onResume() : onStart(testDrill(bank, state, n)))} aria-label={`Test ${n}, ${half ? `go on, ${open.marks.length} answered` : r ? `last score ${r.right} of ${r.total}, ${look === 'passed' ? 'passed' : 'not a pass'}` : 'start'}`}>
                  <svg viewBox="0 0 100 104" className={look} aria-hidden="true">
                    <path d="M50 3C37 17 14 20 8 45 2 71 22 91 50 101 78 91 98 71 92 45 86 20 63 17 50 3Z" />
                    <text x="50" y="72" textAnchor="middle">{n}</text>
                  </svg>
                  <span>{half ? 'Go on' : r ? `${r.right}/${r.total}` : 'Start'}</span>
                </button>
                <a href={testPage(n)} target="_blank" rel="noreferrer" aria-label={`Original test ${n}, opens the practice site`}>Original</a>
              </li>
            )
          })}
        </ol>
      </section>
    </main>
  )
}

const STANDING: Record<Standing, string> = { known: 'Known', missed: 'To fix', new: 'New' }

const TopicPage = ({ bank, state, topic, open, onStart, onResume }: Ready & { topic: BankTopic }) => {
  const facts = factsIn(bank, topic.id)
  const k = tally(state, facts)
  const long = facts.length > SHORT
  const half = open?.key === topic.id && open.marks.length > 0
  const start = (size: number) => onStart(topicDrill(bank, state, topic, size))
  return (
    <main className="page topics-page">
      <Back onClick={() => { location.hash = '/topics' }}>Topics</Back>
      <h1>{topic.name}</h1>
      <p>{topic.blurb}</p>
      <div className="topic-know"><Bar known={k.known} missed={k.missed} of={facts.length} /><p>{k.known} known, {k.missed} to fix, {k.new} new</p></div>
      <div className="actions">
        {half && <button type="button" className="go" onClick={onResume}>Keep going, {open.marks.length} of {open.items.length} done</button>}
        <button type="button" className={half ? 'quiet' : 'go'} onClick={() => start(long ? SHORT : facts.length)}>{half ? 'Start over with' : 'Practice'} {long ? SHORT : `all ${facts.length}`}</button>
        {long && !half && <button type="button" className="quiet" onClick={() => start(facts.length)}>All {facts.length} in one go</button>}
      </div>
      <section>
        <h2>What the tests ask here</h2>
        <p>{count(facts.length, 'fact')}, most asked first.</p>
        <ul className="fact-rows">
          {mostAsked(facts).map((f) => { const now = standing(state, f.id); return <FactRow key={f.id} f={f} mark={<b className={now}>{STANDING[now]}</b>} /> })}
        </ul>
      </section>
    </main>
  )
}
