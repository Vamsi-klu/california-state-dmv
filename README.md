# Permit Road Trip

A seven-day practice app for the California DMV knowledge test (Class C). Three days to learn the rules, then four days of exam-level tests with coaching on every mistake.

## How the week works

| Day | Stop | What happens |
| --- | --- | --- |
| 1 | Redwood Coast | Learn signs, signals and lanes |
| 2 | Golden Gate | Learn who goes first, speed and parking |
| 3 | Yosemite | Learn emergencies and the law |
| 4 to 6 | Big Sur, Santa Monica, Joshua Tree | Practice tests 1 to 3, then coaching |
| 7 | San Diego | Final test, then coaching |

- **Study days.** Read four short rule cards, answer four questions about those rules, repeat. 32 rules a day.
- **Test days.** 36 exam-level questions with no hints. At least four per topic, and the rest go where you are weakest.
- **Coaching.** For each mistake you see what you picked, the right answer and why the wrong one was tempting. Then you get a *different* question on the same rule. Fixed rules come back in the next test.
- **For low-energy days.** On study days pick 4 rules, 8 rules or all of it. You can stop at any point and your place is saved.
- **Hands-on questions.** Tap the car that goes first, turn the wheels for hill parking, slide to a speed or distance, put steps in order.
- **Extra practice.** Mistakes notebook, number flip cards, and a practice exam you can repeat.
- **Reminders.** The home page makes a calendar file with one alert a day.

## Accounts

People sign in with a username and password. Progress follows the account to any device, and keeps working offline until it can be saved.

- Passwords are stored as salted scrypt hashes. Session tokens and recovery codes are stored only as hashes.
- The login cookie is `HttpOnly`, `Secure` and `SameSite=Lax`. Requests that change anything must come from the app's own pages.
- Repeated wrong passwords from one address are blocked for 15 minutes. The owner can still log in from elsewhere.
- There is no email, so each account gets a recovery code for a forgotten password.
- The activity log records answers, pages, settings and logins. `server/events.ts` lists every event and field it accepts. People can see, download and delete their own log.

## Run it

```bash
npm install
npm run dev
```

Without `DATABASE_URL` the local server uses an in-memory Postgres that is empty again after a restart. Set `DATABASE_URL` to use a real one, and create the tables first with `node scripts/migrate.mjs`.

| Command | What it does |
| --- | --- |
| `npm test` | Checks the question bank, the learning engine and the server |
| `npm run e2e` | Plays the app in a real browser on phone and desktop sizes (run `npx playwright install chromium` once) |
| `npm run build` | Type-checks and builds to `dist/` |

With the dev server running, `/#/gallery` shows every drawing on one page.

## Deploy

Vercel builds every push to `main`. The project needs a Postgres database with `DATABASE_URL` set (Neon from the Vercel Marketplace does this). Each build creates any missing tables first, and a production build without a database fails on purpose.

## Where things are

- `src/data/` has the 96 rules and their questions, one file per topic. `hard.ts` has two exam-level questions per rule, each with a note on the tempting mistake. In a three-choice question the first answer is the right one. The app shuffles them.
- `src/lib/engine.ts` picks questions, records answers, builds tests and queues coaching. It has no UI code.
- `src/lib/account.ts` keeps progress and the log in the browser and sends them to the server. `merge.ts` combines work from two devices.
- `server/` has the API and the table definitions. `api/[action].ts` is the Vercel entry point.
- `src/ui/` has the drawings and question cards. `src/screens/` has the pages.

To add a question, add it to the end of a rule's list. Question ids come from their position, so inserting one in the middle would change saved progress.

## Sources

Rules follow the *California Driver's Handbook* (DL 600, 2025 edition), with one update: the "slow down, move over" law was widened on January 1, 2026 (AB 390).

> California Driver's Handbook, California Department of Motor Vehicles, licensed under CC BY-NC 4.0.

That license is for non-commercial use, so keep this project non-commercial. Questions and explanations are rewritten for practice.

DMV states an 80% pass mark. It does not list the number of questions on its current pages. 36 is the number usually reported for applicants 18 and over.

This is an independent study tool. It is not run or approved by the DMV.
