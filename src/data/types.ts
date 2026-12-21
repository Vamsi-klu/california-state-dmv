export type TopicId = 'signs' | 'lanes' | 'yield' | 'speed' | 'safe' | 'law'

export type SignId =
  | 'stop' | 'yield' | 'doNotEnter' | 'wrongWay' | 'rrAdvance' | 'crossbuck' | 'school'
  | 'noUturn' | 'noLeft' | 'slippery' | 'merge' | 'laneEnds' | 'addedLane' | 'divided'
  | 'twoWay' | 'winding' | 'slowVehicle' | 'workAhead' | 'signalAhead' | 'diamond' | 'rectangle'

export type SignalId =
  | 'red' | 'redArrow' | 'flashRed' | 'yellow' | 'flashYellow' | 'flashYellowArrow'
  | 'green' | 'greenArrow' | 'dark'

export type LinesId =
  | 'doubleYellow' | 'brokenYours' | 'solidYours' | 'barrier' | 'dashedWhite'
  | 'doubleWhite' | 'yieldLine' | 'centerTurn' | 'hov'

export type Side = 'N' | 'E' | 'S' | 'W'
export interface SceneCar { id: string; from: Side; to: Side; color: string; label: string; you?: boolean }

export type Scene =
  | { k: 'cross'; shape: 'four' | 'tee'; control: 'stop' | 'none'; cars: SceneCar[]; ped?: boolean; order: string[] }
  | { k: 'hill'; order: string[] }
  | { k: 'round'; order: string[] }
  | { k: 'truck' }
  | { k: 'curbs' }
  | { k: 'bus'; divided: boolean }

export type Visual =
  | { t: 'sign'; id: SignId }
  | { t: 'signal'; id: SignalId }
  | { t: 'lines'; id: LinesId }
  | { t: 'hand'; id: 'left' | 'right' | 'stop' }
  | { t: 'scene'; scene: Scene }

interface Base {
  id: string; concept: string; q: string; why?: string; visual?: Visual
  /** Written to exam level: every wrong answer is a mistake people really make. */
  hard?: boolean
}
/** The first entry of `a` is always the right one. The app shuffles before showing. */
export interface McQ extends Base { kind: 'mc'; a: [string, string, string] }
export interface VerdictQ extends Base { kind: 'verdict'; legal: boolean }
export interface DialQ extends Base {
  kind: 'dial'; answer: number; unit: string; min: number; max: number; step: number; alts: [number, number]
}
export interface OrderQ extends Base { kind: 'order'; steps: string[] }
export interface TapQ extends Base { kind: 'tap'; scene: Scene; answer: string }
export interface WheelsQ extends Base { kind: 'wheels'; grade: 'up' | 'down'; curb: boolean; answer: 'left' | 'right' }
export type Question = McQ | VerdictQ | DialQ | OrderQ | TapQ | WheelsQ

export interface Concept {
  id: string
  topic: TopicId
  title: string
  /** The rule, in plain words, from the handbook. */
  rule: string
  /** A memory trick. */
  hook: string
  /** Printed page number in the handbook. The PDF page is this plus 6. */
  page: number
  visual?: Visual
}
