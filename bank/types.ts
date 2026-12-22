import type { Question } from '../src/data/types.ts'

export interface BankTopic { id: string; name: string; blurb: string }

/** One thing the practice tests ask about, however many times and ways they ask it. */
export interface Fact {
  id: string
  topic: string
  /** The answer in one or two short sentences. */
  say: string
  /** Every place the 20 tests ask about it, as "test.question". */
  from: string[]
  /** Page and heading in DMV's web handbook. */
  see?: [page: string, heading: string]
  /** Where the practice site and California's rules differ, or a newer law applies. */
  note?: string
  /** The tests ask it, but the current handbook does not cover it. */
  extra?: boolean
  questions: Question[]
}
export interface Bank { version: string; topics: BankTopic[]; facts: Fact[] }
