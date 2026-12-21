import type { Concept, Question, TopicId } from './types'
import type { Rule } from './author'
import { signs } from './signs'
import { lanes } from './lanes'
import { yielding } from './yield'
import { speed } from './speed'
import { safe } from './safe'
import { law } from './law'
import { HARD } from './hard'

export const RULES: Rule[] = [...signs, ...lanes, ...yielding, ...speed, ...safe, ...law].map((r) => ({
  ...r,
  questions: [
    ...r.questions,
    ...(HARD[r.id] ?? []).map(([q, right, w1, w2, why, x], i): Question => ({ kind: 'mc', id: `${r.id}-h${i + 1}`, concept: r.id, q, a: [right, w1, w2], why, hard: true, ...x })),
  ],
}))
export const CONCEPT = new Map<string, Rule>(RULES.map((r) => [r.id, r]))
export const QUESTIONS: Question[] = RULES.flatMap((r) => r.questions)
export const QUESTION = new Map<string, Question>(QUESTIONS.map((q) => [q.id, q]))
export const rulesIn = (t: TopicId): Rule[] => RULES.filter((r) => r.topic === t)

export const TOPIC_NAME: Record<TopicId, string> = {
  signs: 'Signs and signals',
  lanes: 'Lanes and turns',
  yield: 'Who goes first',
  speed: 'Speed and parking',
  safe: 'Weather and emergencies',
  law: 'Alcohol, phones and the law',
}

export const HANDBOOK = 'https://www.dmv.ca.gov/portal/file/california-driver-handbook-pdf/'
/** The PDF has six pages before printed page 1. */
export const handbookLink = (page: number) => `${HANDBOOK}#page=${page + 6}`

export type { Concept, Question, TopicId, Rule }
export type * from './types'
