import { createContext, useEffect, useState } from 'react'
import type { RefObject } from 'react'

/*
 * What the instructor notices about an answer. All of it happens inside this app:
 * no camera, no microphone, no location, and nothing from other apps or pages.
 */

export type Input = 'touch' | 'mouse' | 'pen' | 'key'

/** How a question was answered. Times are in milliseconds. */
export interface How {
  /** Until the first touch, key, or look at an answer with the pointer. */
  first: number
  /** Changes of mind before locking it in. */
  switches: number
  /** Different answers the pointer rested on. */
  looks: number
  /** With the app out of sight. */
  away: number
  /** The longest pause between two actions. */
  idle: number
  scrolls: number
  input: Input
  /** The first steps, as [time, what]. */
  trace: [number, string][]
}

/** One answer with everything measured about it. A row in the `answer_signals` table. */
export interface Signal {
  /** The visit it was given in, and its number there: 1, 2, 3. Together they name the answer. Each time the app is opened is a new visit, also in a second tab. */
  visit: string
  seq: number
  /** How often it was completed since, with the reading time for example. The latest version counts. */
  edit?: number
  /** The last erase that visit knew of. Only for this browser, the server does not keep it. */
  under?: string | null
  /** The learner's "Start over" count at that moment. */
  epoch: number
  at: string
  /** A fact id from the 20 tests, or a rule id from the plan. */
  about: string
  q: string
  kind: string
  topic: string
  /** study, test, exam, coaching, topics, site-test or drive. */
  where: string
  ok: boolean
  given: string
  /** Letters to read before answering. */
  chars: number
  hard: boolean
  /** The rule was shown shortly before the question. */
  taught: boolean
  /** Seconds between the two. */
  shown?: number
  /** The other rules on the revision card before it, which get no question. */
  card?: string[]
  /** The learner said it was a guess. */
  guessed: boolean
  /* How it was answered. Missing when the learner paused this. */
  ms?: number
  first?: number
  switches?: number
  looks?: number
  away?: number
  idle?: number
  scrolls?: number
  input?: Input
  /** Time spent on the explanation. */
  dwell?: number
  replays?: number
  handbook?: number
  screen?: 'phone' | 'tablet' | 'desktop'
  /** Local time of day, with minutes as a fraction, and day of the week from 0 (Sunday). */
  hour: number
  weekday: number
  /** Place in the sitting, from 1. */
  pos: number
  /** Seconds since this last came up. */
  gap?: number
  /* What the models said before the answer: chance of a right answer. */
  p?: number
  pMemory?: number
  pSkill?: number
  pRegression?: number
  pNetwork?: number
  /** Chance that the learner knows it: before, given the answer, and after the explanation. */
  before?: number
  known?: number
  after?: number
  /** Speed compared with the learner's own usual. Below zero is faster. */
  pace?: number
  /** Exam points this answer should add on test day. */
  gain?: number
  /* What the coach did, when it picked the question. */
  move?: string
  trial?: boolean
  reward?: number
  /** Value of each strategy as the Q-network saw it. */
  values?: number[]
  trace?: [number, string][]
}

const MAX_TRACE = 40
const KEYS = /^([1-9]|Arrow\w+|Enter|Tab| )$/

/** Watches one question while it is open. */
export class Watch {
  private t0 = performance.now()
  private last = this.t0
  private firstAt?: number
  private hidden?: number
  private lastScroll = -Infinity
  private seen = new Set<number>()
  private input?: Input
  private switches = 0
  private away = 0
  private idle = 0
  private scrolls = 0
  private trace: [number, string][] = []

  private log(what: string, t: number) { if (this.trace.length < MAX_TRACE) this.trace.push([Math.round(t - this.t0), what]) }
  step(what: string, input?: Input) {
    const t = performance.now()
    this.firstAt ??= t
    this.idle = Math.max(this.idle, t - this.last); this.last = t
    if (input) this.input = input
    this.log(what, t)
  }
  look(i: number) { if (!this.seen.has(i)) { this.seen.add(i); this.step(`look ${i}`, 'mouse') } }
  /** The learner took back or swapped an answer. */
  change() { this.switches++; this.log('change', performance.now()) }
  scroll() { const t = performance.now(); if (t - this.lastScroll > 400) this.scrolls++; this.lastScroll = t }
  hide() { this.hidden ??= performance.now() }
  show() { if (this.hidden === undefined) return; const t = performance.now(); this.away += t - this.hidden; this.hidden = undefined; this.last = t; this.log('back', t) }

  take(): How {
    const t = performance.now()
    this.show()
    return {
      first: Math.round((this.firstAt ?? t) - this.t0), switches: this.switches, looks: this.seen.size, away: Math.round(this.away), idle: Math.round(Math.max(this.idle, t - this.last)),
      scrolls: this.scrolls, input: this.input ?? 'touch', trace: this.trace,
    }
  }
}

const PARTS = 'button, input, label, [data-target]'
/** Watches what happens inside `box` until the question is answered. */
export const useWatch = (box: RefObject<HTMLElement | null>, open: boolean): Watch => {
  const [w] = useState(() => new Watch())
  useEffect(() => {
    if (!open) return
    const which = (t: EventTarget | null) => { const hit = t instanceof Element ? t.closest(PARTS) : null; return hit && box.current?.contains(hit) ? [...box.current.querySelectorAll(PARTS)].indexOf(hit) : -1 }
    const down = (e: PointerEvent) => w.step(`press ${which(e.target)}`, e.pointerType === 'mouse' || e.pointerType === 'pen' ? e.pointerType : 'touch')
    const over = (e: PointerEvent) => { if (e.pointerType === 'mouse') { const i = which(e.target); if (i >= 0) w.look(i) } }
    const key = (e: KeyboardEvent) => w.step(KEYS.test(e.key) ? `key ${e.key.trim() || 'Space'}` : 'key', 'key')
    const scroll = () => w.scroll()
    const seen = () => (document.visibilityState === 'hidden' ? w.hide() : w.show())
    addEventListener('pointerdown', down, true); addEventListener('pointerover', over, true); addEventListener('keydown', key, true)
    addEventListener('scroll', scroll, { passive: true }); document.addEventListener('visibilitychange', seen)
    return () => {
      removeEventListener('pointerdown', down, true); removeEventListener('pointerover', over, true); removeEventListener('keydown', key, true)
      removeEventListener('scroll', scroll); document.removeEventListener('visibilitychange', seen)
    }
  }, [box, open, w])
  return w
}

export type OnAnswer = (ok: boolean, given: string, ms: number, how: How) => void

/** Called when an answered question leaves the screen, so the reading time of its explanation is known. */
export const AnsweredContext = createContext<() => void>(() => {})
