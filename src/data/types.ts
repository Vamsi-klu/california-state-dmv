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
  | 'doubleWhite' | 'yieldLine' | 'centerTurn' | 'hov' | 'brokenYellow' | 'exitLane' | 'sharrow'

/** Signs the practice tests show. Drawn in src/ui/RoadSign.tsx. */
export type RoadSignId =
  | 'hill' | 'lane-ends' | 'slippery' | 'divided' | 'divided-ends' | 'two-way' | 'merge' | 'cross-road' | 'side-road'
  | 'sharp-turn' | 'curve' | 'double-curve' | 'winding' | 'big-arrow' | 'dip' | 'stop-ahead' | 'yield-ahead' | 'signal-ahead'
  | 'pedestrian' | 'school' | 'roundabout' | 'railroad' | 'workers' | 'slow-vehicle' | 'stop' | 'yield' | 'do-not-enter'
  | 'wrong-way' | 'no-right' | 'no-left' | 'no-u-turn' | 'no-turn-on-red' | 'do-not-pass' | 'one-way' | 'left-only'
  | 'straight-or-left' | 'u-turn-only' | 'left-yield-green' | 'speed-limit' | 'center-lane' | 'hov' | 'disabled'
  | 'no-parking' | 'no-parking-hours' | 'hospital' | 'phone' | 'county' | 'exit-only' | 'guide'
/** Sign outlines with nothing on them. */
export type ShapeId = 'octagon' | 'triangle' | 'diamond' | 'pennant' | 'pentagon' | 'circle' | 'rectangle'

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
  | { t: 'road'; id: RoadSignId }
  | { t: 'shape'; id: ShapeId }
  | { t: 'hand-light' }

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
/** Tap the right picture. The first one is the answer. */
export interface PickQ extends Base { kind: 'pick'; options: Visual[] }
export type Question = McQ | VerdictQ | DialQ | OrderQ | TapQ | WheelsQ | PickQ

export interface Concept {
  id: string
  topic: TopicId
  title: string
  /** The rule from the handbook as short bullet points. Words between ** are bold. */
  points: string[]
  /** A memory trick. */
  hook: string
  /** Printed page number in the handbook. The PDF page is this plus 6. */
  page: number
  visual?: Visual
}
