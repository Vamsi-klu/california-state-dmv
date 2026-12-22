import { describe, expect, it } from 'vitest'
import { play } from './random-play'
import type { Rules } from './random-play'

/* More rounds, or another start: ROUNDS=500 SEED=1000 npx vitest run tests/instructor-random.test.ts */
const ROUNDS = Number(process.env.ROUNDS ?? 40), SEED = Number(process.env.SEED ?? 1)
const all = async (rules: Rules) => {
  for (let seed = SEED; seed < SEED + ROUNDS; seed++) {
    const { wrong, log } = await play(seed, rules)
    expect(wrong, `seed ${seed} ${JSON.stringify(rules)}\n${log.join('\n')}`).toEqual([])
  }
}

describe('random play: every answer counts exactly once, everywhere', () => {
  it('on three devices with bad connections', () => all({}), 60_000)
  it('with two tabs, and an instructor that loads slowly and gets updates', () => all({ tabs: true, slow: true }), 60_000)
  it('when the learner erases everything or starts over', () => all({ erase: true, slow: true }), 60_000)
  it('with two tabs, erasing and wrong clocks', () => all({ tabs: true, erase: true, clocks: true, slow: true }), 60_000)
})
