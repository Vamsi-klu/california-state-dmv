import type { Fact } from '../../bank/types.ts'
import { CONCEPT, TOPIC_NAME } from '../data'
import { plain } from './points'

/** Plain text a learner can paste into a chat to ask for more help. */
export const mistakesText = (ids: string[], facts: Fact[] = []): string =>
  [
    'I am studying for the California DMV knowledge test. Please teach me these rules with examples, then quiz me on them:',
    ...[...new Set(ids)].map((id) => { const r = CONCEPT.get(id)!; return `- ${r.title} (${TOPIC_NAME[r.topic]}, handbook page ${r.page}): ${r.points.map(plain).join('. ')}.` }),
    ...facts.map((f) => `- ${f.say}`),
  ].join('\n')
