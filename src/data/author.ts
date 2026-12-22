import type { Concept, Question, Scene, TopicId, Visual } from './types'

type NoId<T> = T extends unknown ? Omit<T, 'id' | 'concept'> : never
export type Draft = NoId<Question>
type Extra = { why?: string; visual?: Visual }

export const mc = (q: string, right: string, w1: string, w2: string, x: Extra = {}): Draft => ({ kind: 'mc', q, a: [right, w1, w2], ...x })
export const legal = (q: string, x: Extra = {}): Draft => ({ kind: 'verdict', q, legal: true, ...x })
export const illegal = (q: string, x: Extra = {}): Draft => ({ kind: 'verdict', q, legal: false, ...x })
export const dial = (
  q: string, answer: number, unit: string, [min, max, step]: [number, number, number], alts: [number, number], x: Extra = {},
): Draft => ({ kind: 'dial', q, answer, unit, min, max, step, alts, ...x })
export const order = (q: string, steps: string[], x: Extra = {}): Draft => ({ kind: 'order', q, steps, ...x })
export const tap = (q: string, scene: Scene, answer: string, x: Extra = {}): Draft => ({ kind: 'tap', q, scene, answer, ...x })
export const wheels = (q: string, grade: 'up' | 'down', curb: boolean, x: Extra = {}): Draft => ({
  kind: 'wheels', q, grade, curb, answer: grade === 'up' && curb ? 'left' : 'right', ...x,
})

export const sign = (id: Extract<Visual, { t: 'sign' }>['id']): { visual: Visual } => ({ visual: { t: 'sign', id } })
export const signal = (id: Extract<Visual, { t: 'signal' }>['id']): { visual: Visual } => ({ visual: { t: 'signal', id } })
export const lines = (id: Extract<Visual, { t: 'lines' }>['id']): { visual: Visual } => ({ visual: { t: 'lines', id } })
export const hand = (id: 'left' | 'right' | 'stop'): { visual: Visual } => ({ visual: { t: 'hand', id } })
export const scene = (s: Scene): { visual: Visual } => ({ visual: { t: 'scene', scene: s } })

export interface Rule extends Concept { questions: Question[] }

export const rule = (
  id: string, topic: TopicId, page: number, title: string, points: string[], hook: string, drafts: Draft[], x: { visual?: Visual } = {},
): Rule => ({
  id, topic, page, title, points, hook, ...x,
  questions: drafts.map((d, i) => ({ ...d, id: `${id}-${i + 1}`, concept: id }) as Question),
})
