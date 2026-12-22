import { createHash } from 'node:crypto'
import { night, trouble } from './conditions.ts'
import { park, passing, space, speed } from './driving.ts'
import { car, crash, dui } from './law.ts'
import { first, lights, markings, turns } from './road.ts'
import { big, people } from './sharing.ts'
import { colors, rules, warn } from './signs.ts'
import type { Bank } from './types.ts'

const groups = [warn, rules, colors, lights, markings, turns, first, people, big, speed, space, passing, park, night, trouble, car, dui, crash]
const content = { topics: groups.map(({ id, name, blurb }) => ({ id, name, blurb })), facts: groups.flatMap((g) => g.facts) }

/** Everything the 20 California practice tests ask about, in our own words. The version changes whenever the content does. */
export const BANK: Bank = { version: createHash('sha256').update(JSON.stringify(content)).digest('hex').slice(0, 16), ...content }
