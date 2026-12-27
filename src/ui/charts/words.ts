import type { Expert, Kind } from '../../brain/brain.ts'
import type { Move } from '../../brain/coach.ts'

/** The instructor's strategies, in plain words. */
export const MOVE_TEXT: Record<Move, { name: string; does: string }> = {
  repair: { name: 'Fix a miss', does: 'Asks again about something you got wrong.' },
  refresh: { name: 'Refresh', does: 'Brings something back before you forget it.' },
  fresh: { name: 'Something new', does: 'Asks about something you have not seen yet.' },
  teach: { name: 'Show, then ask', does: 'Explains a rule and asks about it right after.' },
  weak: { name: 'Weakest topic', does: 'Works on the topic you know least.' },
  alike: { name: 'Look-alikes', does: 'Puts things that are easy to mix up close together.' },
  easy: { name: 'Easy win', does: 'Asks something you know well, to keep you going.' },
  mixed: { name: 'Like the test', does: 'Picks at random, the way the practice tests do.' },
}

/** The four models that predict every answer. */
export const EXPERT_TEXT: Record<Expert, { name: string; does: string; known: string }> = {
  memory: { name: 'Memory', does: 'Keeps a chance that you know each rule, and lets it fade with time.', known: 'Bayesian knowledge tracing with a forgetting curve' },
  skill: { name: 'Skill', does: 'Knows how strong you are overall and in each topic.', known: 'Item response theory' },
  regression: { name: 'Regression', does: 'Weighs facts about each question, such as the topic and how long ago you saw it.', known: 'Logistic regression' },
  network: { name: 'Neural network', does: 'Reads your answers in order and looks for patterns the others miss.', known: 'Recurrent network (GRU)' },
}

/** How long the learner remembers things, next to what was expected at the start. */
export const LASTS_TEXT = {
  longer: ['Longer than expected', 'What you learn fades more slowly than the app assumed at first.'],
  shorter: ['Shorter than expected', 'What you learn fades faster than the app assumed at first. A short drive every day helps.'],
  same: ['About average', 'No clear difference so far.'],
} as const

export const KIND_TEXT: Record<Kind, string> = { mc: 'Three choices', verdict: 'Legal or not', dial: 'Numbers on a slider', order: 'Steps in order', tap: 'Tap the picture', wheels: 'Turn the wheels', pick: 'Pick the picture' }
export const WHERE_TEXT: Record<string, string> = { study: 'Study check', review: 'Revision', test: 'Test in the plan', exam: 'Practice exam', coaching: 'Coaching', topics: 'Topic practice', 'site-test': 'One of the 20 practice tests', drive: 'Drive with your instructor' }

export type HabitGroup = 'hour' | 'place' | 'speed' | 'change' | 'reading'
/** Every situation the habits are counted in: a label for tables, and words that finish the sentence "You do better ...". */
export const HABIT_TEXT: Record<HabitGroup, { name: string; label: string[]; when: string[]; better: string[]; worse: string[] }> = {
  hour: {
    name: 'Time of day', label: ['Morning (5 to 12)', 'Afternoon (12 to 5)', 'Evening (5 to 10)', 'Night (10 to 5)'], when: ['in the morning', 'in the afternoon', 'in the evening', 'at night'],
    better: Array(4).fill('A good time for the hard topics.'), worse: Array(4).fill('Keep the hard topics for another time of day.'),
  },
  place: {
    name: 'Length of a sitting', label: ['Questions 1 to 10', 'Questions 11 to 20', 'Questions 21 to 30', 'After question 30'], when: ['in the first 10 questions', 'in questions 11 to 20', 'in questions 21 to 30', 'after 30 questions in a row'],
    better: ['Short sittings suit you.', 'You need a few questions to warm up.', 'You need a while to warm up.', 'Long sittings suit you.'], worse: ['Start with a few easy ones.', 'Try stopping after 10.', 'Try a break after 20.', 'Try a break after 30.'],
  },
  speed: {
    name: 'Speed', label: ['Faster than usual', 'Normal speed', 'Slower than usual'], when: ['when you answer faster than usual', 'at your normal speed', 'when you take longer than usual'],
    better: ['When you know it, you know it.', 'Keep that speed.', 'Taking your time helps you.'], worse: ['Give yourself one more second.', 'Try to be a little quicker or slower.', 'When you have to think long, read the explanation well.'],
  },
  change: {
    name: 'Changing your answer', label: ['Kept the first answer', 'Changed it'], when: ['when you keep your first answer', 'when you change your answer'],
    better: ['', 'A second look helps you.'], worse: ['', 'When you waver, you may not know it yet. Read that explanation well.'],
  },
  reading: {
    name: 'Reading the explanation', label: ['Skipped (under 1.5 seconds)', 'Quick look (1.5 to 5 seconds)', 'Read it (over 5 seconds)'], when: ['the next time, after you skip an explanation', 'the next time, after a quick look at the explanation', 'the next time, after you read the explanation'],
    better: ['You pick things up quickly.', 'A quick look is enough for you.', 'Reading them pays off.'], worse: ['Give the explanation a few seconds.', 'Give the explanation a few more seconds.', 'Those are the hard ones. Ask for them again soon.'],
  },
}
