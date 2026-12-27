import type { Kind } from '../../brain/brain.ts'
import { MOVES } from '../../brain/coach.ts'
import type { Move } from '../../brain/coach.ts'
import { CONCEPT } from '../../data/index.ts'
import type { Signal } from '../../lib/signals.ts'
import { count, pct, time, two } from '../../lib/say.ts'
import { EXPERT_TEXT, KIND_TEXT, MOVE_TEXT, WHERE_TEXT } from './words.ts'

/** What stood out about an answer, in a few words. */
export const noticed = (s: Signal): string[] => [
  s.ms !== undefined ? time(s.ms) : '',
  s.pace !== undefined && s.pace < -1.2 ? 'much faster than usual' : s.pace !== undefined && s.pace > 1.2 ? 'much slower than usual' : '',
  s.switches ? `changed your mind ${s.switches === 1 ? 'once' : `${s.switches} times`}` : '',
  s.away && s.away >= 1000 ? `left the app for ${time(s.away)}` : '',
  s.guessed ? 'you said it was a guess' : '',
  s.dwell !== undefined ? `explanation open for ${time(s.dwell)}` : '',
  s.replays ? 'watched it again' : '',
  s.handbook ? 'opened the handbook' : '',
].filter(Boolean)

const chance = (x: unknown) => pct(x as number)
const ms = (x: unknown) => time(x as number)
const yes = (x: unknown) => (x ? 'Yes' : 'No')
const number = (x: unknown) => two(x as number)
const INPUT: Record<string, string> = { touch: 'Finger', mouse: 'Mouse', pen: 'Pen', key: 'Keyboard' }
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const STEP: Record<string, string> = { look: 'looked at part', press: 'pressed part', key: 'key', change: 'changed your mind', back: 'came back to the app' }
const steps = (x: unknown) => (x as [number, string][]).map(([t, what]) => { const [verb, ...rest] = what.split(' '); return `${(t / 1000).toFixed(1)} s ${verb === 'press' && rest[0] === '-1' ? 'pressed beside the answers' : [STEP[verb] ?? verb, verb === 'look' || verb === 'press' ? Number(rest[0]) + 1 : rest.join(' ')].join(' ').trim()}` }).join(', ') || 'Nothing'

type Row = [label: string, say?: (x: unknown) => string]
/** Every field of a stored answer. A test makes sure that none is missing here. */
const FIELDS: { title: string; rows: Partial<Record<keyof Signal, Row>> }[] = [
  { title: 'The answer', rows: {
    at: ['Time', (x) => new Date(x as string).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'medium' })], ok: ['Right', yes], given: ['You picked'], where: ['Where', (x) => WHERE_TEXT[x as string] ?? String(x)],
    kind: ['Kind of question', (x) => KIND_TEXT[x as Kind] ?? String(x)], topic: ['Topic code'], about: ['Rule code'], q: ['Question code'], chars: ['Letters to read'], hard: ['Exam level', yes],
  } },
  { title: 'How you answered', rows: {
    ms: ['Time to answer', ms], first: ['Time to the first touch', ms], switches: ['Changes of mind'], looks: ['Answers the mouse rested on'], idle: ['Longest pause', ms], away: ['App out of sight', (x) => (x ? ms(x) : 'Not at all')], scrolls: ['Scrolls'],
    input: ['Answered with', (x) => INPUT[x as string] ?? String(x)], trace: ['Step by step', steps], dwell: ['Explanation open for', ms], replays: ['Replays of the scene'], handbook: ['Handbook opened', (x) => count(x as number, 'time')], guessed: ['You said it was a guess', yes],
  } },
  { title: 'The moment', rows: {
    hour: ['Local time', (x) => `${Math.floor(x as number)}:${String(Math.floor(((x as number) % 1) * 60)).padStart(2, '0')}`], weekday: ['Day', (x) => DAYS[x as number]], pos: ['Question in this sitting'], gap: ['Since it last came up', (x) => time((x as number) * 1000)],
    screen: ['Screen', (x) => ({ phone: 'Phone', tablet: 'Tablet', desktop: 'Computer' })[x as string] ?? String(x)], visit: ['Visit code', (x) => String(x).slice(0, 8)], seq: ['Answer number in this visit'], edit: ['Completed after the answer', (x) => (x ? count(x as number, 'time') : 'Not at all')], epoch: ['Times you started over'],
  } },
  { title: 'What the models said before it', rows: {
    p: ['All together: chance of a right answer', chance], pMemory: [EXPERT_TEXT.memory.name, chance], pSkill: [EXPERT_TEXT.skill.name, chance], pRegression: [EXPERT_TEXT.regression.name, chance], pNetwork: [EXPERT_TEXT.network.name, chance],
  } },
  { title: 'What it changed', rows: {
    before: ['Chance you knew it, before', chance], known: ['With your answer', chance], after: ['With the explanation', chance], pace: ['Speed (0 is your usual, minus is faster)', number], gain: ['Points it should add on test day', (x) => (x as number).toFixed(3)],
  } },
  { title: 'What the coach did', rows: {
    move: ['Strategy', (x) => MOVE_TEXT[x as Move]?.name ?? String(x)], taught: ['Rule shown first', yes], shown: ['Rule shown before it', (x) => ((x as number) < 5 ? 'Right before' : `${time((x as number) * 1000)} before`)], card: ['Read again on the same card', (x) => (x as string[]).map((id) => CONCEPT.get(id)?.title ?? id).join(', ')], trial: ['Tried out on purpose', yes], reward: ['Reward the Q-network got', number],
    values: ['Value of each strategy', (x) => (x as number[]).map((v, i) => `${MOVE_TEXT[MOVES[i]]?.name ?? i}: ${two(v)}`).join(', ')],
  } },
]
export const FIELD_NAMES = FIELDS.flatMap((g) => Object.keys(g.rows)) as (keyof Signal)[]

export interface Shown { title: string; rows: [label: string, value: string][] }
/** Everything stored for one answer, in words. Fields that were not measured are left out. */
export const everything = (s: Signal): Shown[] => FIELDS.map(({ title, rows }) => ({
  title, rows: (Object.entries(rows) as [keyof Signal, Row][]).flatMap(([k, [label, say]]): [string, string][] => (s[k] === undefined || s[k] === null || s[k] === '' ? [] : [[label, say ? say(s[k]) : String(s[k])]])),
})).filter((g) => g.rows.length)
