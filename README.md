# Permit Road Trip

A practice app for the California DMV knowledge test (Class C). It has three ways to practice, and they share one memory of what you know:

- **A seven-day plan.** Three days to learn the rules, then four days of exam-level tests with coaching on every mistake.
- **All 20 practice tests, by topic.** 345 facts and 479 interactive questions in 18 topics.
- **Your instructor.** It picks every question for you, learns from how you answer, and tells you your chance to pass.

Every rule is taught as a few short bullet points. The **rule book** has all 96 of them, with a search, and "Back" and "Next" to turn the pages.

## How the week works

| Day | Stop | What happens |
| --- | --- | --- |
| 1 | Redwood Coast | Learn signs, signals and lanes |
| 2 | Golden Gate | Learn who goes first, speed and parking |
| 3 | Yosemite | Learn emergencies and the law |
| 4 to 6 | Big Sur, Santa Monica, Joshua Tree | Practice tests 1 to 3, then coaching |
| 7 | San Diego | Final test, then coaching |

- **Study days.** Read four short rule cards, answer four questions about those rules, repeat. 32 rules a day. "Back" shows any card or answer from the session again. It never changes an answer.
- **Test days.** 36 exam-level questions with no hints. At least four per topic, and the rest go where you are weakest.
- **Coaching.** For each mistake you see what you picked, the right answer and why the wrong one was tempting. Then you get a *different* question on the same rule. Fixed rules come back in the next test.
- **For low-energy days.** On study days pick 4 rules, 8 rules or all of it. You can stop at any point and your place is saved.
- **Hands-on questions.** Tap the car that goes first, turn the wheels for hill parking, slide to a speed or distance, put steps in order.
- **Extra practice.** Mistakes notebook, number flip cards, and a practice exam you can repeat.
- **Reminders.** The home page makes a calendar file with one alert a day.

## The 20 practice tests

The topics and the list of what gets asked come from the 20 California practice tests on [dmv-permit-test.com](https://dmv-permit-test.com/california/practice-test-1.html), 36 questions each. Many of those 720 questions ask the same thing in other words, so they are merged into 345 facts. Every one of the 720 belongs to a fact.

- All questions and explanations are written for this app. None of the site's text or pictures is copied. Every test page links to the original.
- The answers were checked against the California handbook. Where the site differs, the app follows the handbook and says so in a note.
- Practice one topic, take one of the 20 tests, go over what you missed, or start with what comes up most.
- Questions are interactive: tap a sign, slide to a number, decide if something is legal, put steps in order.
- The signs are drawn for this app after the federal sign designs, which are in the public domain.

## Your instructor

You answer, and it does the planning. After every answer, anywhere in the app, it updates what it thinks you know, works out your chance to pass on test day, and chooses what to ask next.

**What it notices.** Right or wrong, time to answer, time to the first move, changes of mind, looking back and forth between answers, scrolling, time away from the app, time spent on the explanation, replays, opening the handbook, time of day, and how long you have been going. All of it inside this app only. It never uses the camera, the microphone or your location. You can pause it, download it or erase it on the dashboard.

**How it learns.** Everything runs in the browser, right after each answer, in plain TypeScript without a machine learning library.

| Part | What it does | Method |
| --- | --- | --- |
| Memory | Keeps a chance that you know each fact, and lets it fade with time. A rule card you just read counts as practice, not as something you knew | Bayesian knowledge tracing, with answer time as evidence, and the FSRS-7 forgetting curve |
| Skill | How strong you are overall and in each topic | Item response theory, hierarchical Bayesian estimates |
| Regression | Weighs facts about you and the question, such as the topic and the time since you saw it | Logistic regression, trained online |
| Neural network | Reads your answers in order and finds patterns the others miss | Recurrent network (GRU) for knowledge tracing, trained before release and fine-tuned on you |
| The vote | Trusts the models that have predicted you best so far | Weighted experts |
| The coach | Chooses one of eight strategies, such as fixing a miss or bringing something back before it fades | Double deep Q-learning, corrected by what you really remembered later (Thompson sampling) |
| The forecast | Your chance to pass, with a range | 40 believable versions of you take the 20 real tests. A bell curve gives each one's chance to pass (a normal approximation, not the exact distribution). The range is made wider the more you answer, because that is when the models were most often too sure |
| Your habits | When and how you do better or worse | Right answers compared with what the models expected. A habit is named only when the difference is more than 2.8 standard errors (normal approximation) |
| Breaks | Notices when you are getting tired | CUSUM change detection on unexpected misses and slow answers together |

**Does it help?** Tested on 1,000 simulated learners who each studied for one to six days, a few short sittings a day. Every way of studying got the same learners and the same time. They started at 23.0 right answers of 36, and 29 is a pass. A second group of 1,000 is unlike the learners used for training: they forget by another law, guess and slip more, tire sooner and learn less from one explanation. They started at 22.2.

| Way of studying | Right of 36 on test day | Pass | Second group | Pass |
| --- | --- | --- | --- | --- |
| Your instructor, as it runs in the app | 27.4 | 44% | 25.2 | 21% |
| Always the question that adds the most right now | 27.2 | 41% | 24.9 | 19% |
| Most asked questions first | 26.9 | 38% | 24.3 | 14% |
| Flashcards | 26.7 | 35% | 24.6 | 15% |
| The 20 tests in order | 26.4 | 36% | 24.4 | 17% |
| Weakest topic first | 26.0 | 30% | 23.9 | 13% |
| Random questions | 25.4 | 24% | 23.6 | 11% |

- The lead over the tests in order was 1.0 points, and 0.8 in the second group.
- Most of the gain comes from the memory model and the eight strategies. Deep Q-learning adds at most 0.1 points to that.
- The neural network predicts answers about as well as the simpler models, not better. It gets more say only if it reads you better.

**Is the forecast honest?** For the same two kinds of learners, this is the average chance to pass that it gave, the true one, and how often the true one was inside the likely range. The first rows are drives with the instructor, the others the seven-day plan on its own.

| When | Said | True | In the range | Second group: said | True | In the range |
| --- | --- | --- | --- | --- | --- | --- |
| After 40 answers | 13% | 14% | 85% | 9% | 6% | 91% |
| After 100 answers | 19% | 21% | 91% | 12% | 8% | 93% |
| After 200 answers | 30% | 32% | 91% | 20% | 12% | 90% |
| After 400 answers | 50% | 53% | 90% | 34% | 22% | 87% |
| Seven-day plan, after day 1 | 12% | 12% | 89% | 8% | 4% | 91% |
| Seven-day plan, after day 2 | 18% | 18% | 88% | 10% | 5% | 87% |
| Seven-day plan, after day 3 | 25% | 24% | 90% | 13% | 6% | 82% |
| Seven-day plan, after day 4 | 28% | 26% | 89% | 12% | 8% | 83% |
| Seven-day plan, after day 5 | 31% | 28% | 90% | 13% | 9% | 86% |
| Seven-day plan, after day 6 | 34% | 30% | 92% | 14% | 10% | 89% |
| Seven-day plan, after day 7 | 36% | 32% | 93% | 14% | 11% | 91% |

- For learners like the ones used for training it was within 4 points of the truth every time.
- For the second group it was too hopeful, by 12 points after 400 answers. If you forget faster than most, take the lower end of the range seriously.
- The range is wide on purpose, mostly 25 to 60 points, so that it holds for both groups. One forecast is a rough guide, and its direction over days says more.
- Simulated learners are not people. Real results can differ.

`src/brain/report.ts` has all the numbers with their ranges.

**Where it is kept.** Each answer is one row in `answer_signals`. These rows are the truth. The models are only a cache of them and can be rebuilt at any time. Each time the app is opened is a visit that numbers its answers 1, 2, 3, so a saved copy of the models can say exactly which answers are in it. That way answers from several devices and tabs, or from a time without a connection, come together without getting lost or counted twice. After you erase everything, nothing from before is accepted again, from any device. `tests/random-play.ts` checks all this with bad connections, reloads, second tabs and wrong clocks.

## Around the app

- The bar at the top leads to the rules, topics, exam, mistakes and progress. It also has sound, theme, settings and "Log out". It is hidden in the middle of a quiz.
- The theme follows the device until you pick light or dark. That choice stays on the device, also after logging out.
- Arrow keys turn the pages of the rule cards. The number keys pick an answer.

## Accounts

People sign in with a username and password. Progress follows the account to any device, and keeps working offline until it can be saved.

- Passwords are stored as salted scrypt hashes. Session tokens and recovery codes are stored only as hashes.
- The login cookie is `HttpOnly`, `Secure` and `SameSite=Lax`. Requests that change anything must come from the app's own pages.
- Repeated wrong passwords from one address are blocked for 15 minutes. The owner can still log in from elsewhere.
- There is no email, so each account gets a recovery code for a forgotten password.
- The activity log records answers, pages, settings and logins. `server/events.ts` lists every event and field it accepts. People can see, download and delete their own log.

## Page views

Vercel Web Analytics counts page views on the live site. The numbers are in the Vercel dashboard, under Analytics.

- Every page of this app comes after a `#` in the address, and Vercel's script only looks at the part before it. So `src/lib/views.ts` reports each page itself, under a name such as `/topics/park`.
- Vercel stores the page, the time, the site or page the visitor came from, the rough location such as the city, and the kind of browser and device. It sets no cookies, and it can tell visitors apart for one day only.
- The app reports no username and no answers, and from the address only the name of the page.
- Someone who pauses measuring on their dashboard in the app is not counted, except on the login page. Their other devices stop once they notice the pause.
- Local runs send nothing. After `npm run build`, `npm run preview` shows in `window.vaq` what would have been counted.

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
| `node scripts/train/run.ts` | Trains the instructor's networks on made-up learners, then measures them. Takes about 20 minutes with 8 processes. Add `--train` to only train or `--measure` to only measure |

With the dev server running, `/#/gallery` shows every drawing on one page.

## Deploy

Vercel builds every push to `main`. The project needs a Postgres database with `DATABASE_URL` set (Neon from the Vercel Marketplace does this). Each build creates any missing tables first and copies `bank/` into the database when it changed. A production build without a database fails on purpose.

Preview builds have a database of their own, so live accounts are not there. They create missing tables and fill an empty question bank, but never replace questions that are already there.

## Where things are

- `src/data/` has the 96 rules and their questions, one file per topic. A rule is a list of bullet points, with the words that matter between `**`. `hard.ts` has two exam-level questions per rule, each with a note on the tempting mistake. In a three-choice question the first answer is the right one. The app shuffles them.
- `src/lib/engine.ts` picks questions, records answers, builds tests and queues coaching. It has no UI code.
- `src/lib/account.ts` keeps progress and the log in the browser and sends them to the server. `merge.ts` combines work from two devices.
- `server/` has the API and the table definitions. `api/[action].ts` is the Vercel entry point.
- `bank/` has the 18 topics, 345 facts and 479 questions from the 20 tests. `bank/links.ts` ties the 96 rules to those facts. `server/seed.ts` copies the bank into Postgres, and the app loads it from there.
- `src/brain/` has the instructor's models, with no UI code. `sim.ts` has the simulated learners used for training and testing.
- `src/lib/instructor.ts` connects the models to the app: it hears every answer, saves, and catches up with other devices. `src/lib/signals.ts` measures how a question is answered, and `server/signals.ts` checks and stores it.
- `src/styles.css` starts with the colors of both themes. Use those names and not fixed colors, except for things that look the same day and night, such as road signs.
- `src/ui/` has the drawings and question cards, and `src/ui/charts/` the dashboard's charts. `src/screens/` has the pages.

To add a question, add it to the end of a rule's or fact's list. Question ids come from their position, so inserting one in the middle would change saved progress.

## Sources

Rules follow the *California Driver's Handbook* (DL 600, 2025 edition), with two updates: the "slow down, move over" law was widened on January 1, 2026 (AB 390), and a five-step belt check for children from 8 to 15 starts on January 1, 2027 (AB 435).

> California Driver's Handbook, California Department of Motor Vehicles, licensed under CC BY-NC 4.0.

That license is for non-commercial use, so keep this project non-commercial. Questions and explanations are rewritten for practice.

DMV states an 80% pass mark. It does not list the number of questions on its current pages. 36 is the number usually reported for applicants 18 and over.

This is an independent study tool. It is not run or approved by the DMV.
