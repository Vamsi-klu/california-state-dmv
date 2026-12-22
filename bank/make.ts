import type { Draft } from '../src/data/author.ts'
import type { Question, RoadSignId, Scene, ShapeId, Visual } from '../src/data/types.ts'
import type { BankTopic, Fact } from './types.ts'

export { dial, hand, illegal, legal, lines, mc, order, scene, signal, tap, wheels } from '../src/data/author.ts'

export const R = (id: RoadSignId): Visual => ({ t: 'road', id })
export const S = (id: ShapeId): Visual => ({ t: 'shape', id })
/** Adds a picture to a question. */
export const road = (id: RoadSignId): { visual: Visual } => ({ visual: R(id) })
export const shape = (id: ShapeId): { visual: Visual } => ({ visual: S(id) })
/** Tap the right picture. The first one is the answer. */
export const pick = (q: string, right: Visual, ...wrong: Visual[]) => ({ kind: 'pick', q, options: [right, ...wrong] }) as unknown as Draft

type Loose = Omit<Fact, 'topic'>
/** `from` is a list like "1.8 3.6". `see` is "page/Heading". */
export const fact = (id: string, from: string, say: string, see: string, drafts: Draft[], x: { note?: string; extra?: boolean } = {}): Loose => ({
  id, say, from: from.split(' '), ...x,
  ...(see ? { see: [see.slice(0, see.indexOf('/')), see.slice(see.indexOf('/') + 1)] as [string, string] } : {}),
  questions: drafts.map((d, i) => ({ ...d, id: `${id}.${i + 1}`, concept: id }) as Question),
})

export interface Group extends BankTopic { facts: Fact[] }
export const group = (id: string, name: string, blurb: string, facts: Loose[]): Group => ({ id, name, blurb, facts: facts.map((f) => ({ ...f, topic: id })) })

/* Pictures of who goes first, shared by several questions. */
const YOU = '#ffc72c'
const RED = '#d8412f'
const BLUE = '#2f7dd1'
const you = { id: 'you', from: 'S', color: YOU, label: 'You', you: true } as const
export const TIE: Scene = { k: 'cross', shape: 'four', control: 'stop', order: ['red', 'you'], cars: [{ ...you, to: 'N' }, { id: 'red', from: 'E', to: 'W', color: RED, label: 'Red' }] }
export const FIRST: Scene = { k: 'cross', shape: 'four', control: 'none', order: ['blue', 'you'], cars: [{ ...you, to: 'N' }, { id: 'blue', from: 'W', to: 'E', color: BLUE, label: 'Blue, here first' }] }
export const TEE: Scene = { k: 'cross', shape: 'tee', control: 'none', order: ['red', 'you'], cars: [{ ...you, to: 'E' }, { id: 'red', from: 'W', to: 'E', color: RED, label: 'Red' }] }
export const LEFT: Scene = { k: 'cross', shape: 'four', control: 'none', order: ['blue', 'you'], cars: [{ ...you, to: 'W', label: 'You turn left' }, { id: 'blue', from: 'N', to: 'S', color: BLUE, label: 'Blue, straight' }] }
export const WALKER: Scene = { k: 'cross', shape: 'four', control: 'none', ped: true, order: ['ped', 'you'], cars: [{ ...you, to: 'E', label: 'You turn right' }] }
