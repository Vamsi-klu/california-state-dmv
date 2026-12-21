# Permit Road Trip

A seven-day practice app for the California DMV knowledge test (Class C). One short quiz a day. Whatever you miss opens the next day's lesson.

## How the week works

| Day | Stop | Topic |
| --- | --- | --- |
| 1 | Redwood Coast | Signs and signals |
| 2 | Golden Gate | Lanes and turns |
| 3 | Yosemite | Who goes first |
| 4 | Big Sur | Speed and parking |
| 5 | Santa Monica | Weather and emergencies |
| 6 | Joshua Tree | Alcohol, phones and the law |
| 7 | San Diego | Full practice exam, 36 questions |

- **Learning from mistakes.** A missed rule becomes a lesson the next day: the rule, a memory trick, then a *different* question on the same rule. Get it right and it comes back once more in a later quiz.
- **For low-energy days.** Pick 4, 8 or 16 questions. You can stop at any rest stop and your place is saved.
- **Question types.** Tap the car that goes first, turn the wheels for hill parking, slide to a speed or distance, put steps in order, call it legal or not legal, and plain three-choice questions.
- **Extra practice.** Mistakes notebook, number flip cards, and a practice exam you can repeat.
- **Reminders.** The home page makes a calendar file with one alert a day.

Progress is stored in the browser (`localStorage`). There is no account, server or tracking. Settings has a code for moving progress to another device.

## Run it

```bash
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm test` | Checks the question bank and the learning engine |
| `npm run e2e` | Plays the app in a real browser on phone and desktop sizes (run `npx playwright install chromium` once) |
| `npm run build` | Type-checks and builds to `dist/` |

With the dev server running, `/#/gallery` shows every drawing on one page.

## Where things are

- `src/data/` has the 96 rules and their questions, one file per topic. In a three-choice question the first answer is the right one. The app shuffles them.
- `src/lib/engine.ts` picks questions, records answers and builds lessons. It has no UI code.
- `src/ui/` has the drawings and question cards. `src/screens/` has the pages.

To add a question, add it to the end of a rule's list. Question ids come from their position, so inserting one in the middle would change saved progress.

## Sources

Rules follow the *California Driver's Handbook* (DL 600, 2025 edition), with one update: the "slow down, move over" law was widened on January 1, 2026 (AB 390).

> California Driver's Handbook, California Department of Motor Vehicles, licensed under CC BY-NC 4.0.

That license is for non-commercial use, so keep this project non-commercial. Questions and explanations are rewritten for practice.

DMV states an 80% pass mark. It does not list the number of questions on its current pages. 36 is the number usually reported for applicants 18 and over.

This is an independent study tool. It is not run or approved by the DMV.
