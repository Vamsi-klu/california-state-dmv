# Permit Road Trip

A practice app for the California DMV knowledge test (Class C). It has three ways to practice, and they share one memory of what you know:

- **An eight-day plan.** Three days to learn the rules, one day to revise all of them, then four days of tests like the real one, with coaching on every mistake.
- **All 20 practice tests, by topic.** 345 facts and 479 interactive questions in 18 topics.
- **Your instructor.** It picks every question for you, learns from how you answer, and tells you your chance to pass.

Every rule is taught as a few short bullet points. The **rule book** has all 144 of them, with a search, and "Back" and "Next" to turn the pages.

## How the plan works

| Day | Stop | What happens |
| --- | --- | --- |
| 1 | Redwood Coast | Learn signs, signals and lanes |
| 2 | Golden Gate | Learn who goes first, speed and parking |
| 3 | Yosemite | Learn emergencies and the law |
| 4 | Monterey | Revise everything from the first three days |
| 5 to 7 | Big Sur, Santa Monica, Joshua Tree | Practice tests 1 to 3, then coaching |
| 8 | San Diego | Final test, then coaching |

- **Study days.** Read four short rule cards, answer four questions about those rules, repeat. 48 rules a day. "Back" shows any card or answer from the session again. It never changes an answer.
- **Revision day.** All 144 rules on 36 cards, your weakest topic first. A card starts with only the names of four rules. Say them from memory, show them, and mark the ones you were not sure of. You get a question on each of those, and they come first in the next tests, up to nine from one topic. Sure of all four? Then you get one question, on the rule that needs it most.
- **Test days.** 36 questions with no hints, at exam level as long as a rule still has a new one. At least four per topic, and the rest go where you are weakest.
- **On every test.** Blood alcohol, the rights of people on foot, fleeing from police, and reporting the sale of a car. By law the first three are on every real test. A DMV report from 2002 adds the last one.
- **What the tests reach.** A rule you missed comes back in the next test. Once it is right there, it makes room for rules that no test has asked about. Without a miss, the four tests get through 136 of the 144 rules. With one wrong answer in five it is about 122.
- **Coaching.** For each mistake you see what you picked, the right answer and why the wrong one was tempting. Then you get a *different* question on the same rule. Fixed rules come back in the next test.
- **For low-energy days.** Pick 4 rules, 8 rules or all of it. On the revision day it is 4 cards, 8 cards or all of it. You can stop at any point and your place is saved.
- **When rules are added later.** A study day you already finished opens again, for just the new rules. They can all be done in one sitting. Your test results stay.
- **Hands-on questions.** Tap the car that goes first, turn the wheels for hill parking, slide to a speed or distance, put steps in order.
- **Extra practice.** Mistakes notebook, number flip cards, and a practice exam you can repeat.
- **Reminders.** The home page makes a calendar file with one alert a day.

## Does it cover the real test?

DMV says that all questions come from the *California Driver's Handbook*, and it does not publish them. So nobody can promise that nothing else comes up. This is what the rules were checked against:

- **The handbook.** It was split into 983 statements that could become a question. The first 96 rules taught 343 of them in full and 149 in part. The other 48 rules were written from what was missing. Of the 640 that were missing or taught in part, 462 looked likely to be asked, and the rules now teach 428 of those. The last 34 were left out on purpose, such as sticker sizes on windows and what a car needs for the drive test.
- **DMV's own sample tests.** They have 50 questions. The first 96 rules had the answer to 37 of them, which is not enough to pass. Now they have it for all 50.
- **The 20 practice tests.** They have 720 questions. Among the first 96 rules there was one for 432 of them, and now there is one for 702. Most of the rest is not in the handbook.
- **The law.** Every test must ask about the blood alcohol table, the rights of people on foot and fleeing from police (Vehicle Code [1666](https://california.public.law/codes/vehicle_code_section_1666) and [1666.1](https://california.public.law/codes/vehicle_code_section_1666.1)). A [DMV report from 2002](https://www.dmv.ca.gov/portal/uploads/2020/04/S2-196.pdf) adds the days to report a sale. The Vehicle Code does not ask for that today.
- **The cards alone.** Six AI readers got only the rule cards and the questions, without the answers. All 821 of their answers were right. They were unsure about 46, so 35 cards were made clearer. A new reader then got all 196 questions on those cards right.

## The 20 practice tests

The topics and the list of what gets asked come from the 20 California practice tests on [dmv-permit-test.com](https://dmv-permit-test.com/california/practice-test-1.html), 36 questions each. Many of those 720 questions ask the same thing in other words, so they are merged into 345 facts. Every one of the 720 belongs to a fact.

- All questions and explanations are written for this app. None of the site's text or pictures is copied. Every test page links to the original.
- The answers were checked against the California handbook. Where the site differs, the app follows the handbook and says so in a note.
- Practice one topic, take one of the 20 tests, go over what you missed, or start with what comes up most.
- Questions are interactive: tap a sign, slide to a number, decide if something is legal, put steps in order.
- The signs are drawn for this app after the federal sign designs, which are in the public domain.

## Your instructor

You answer, and it does the planning. After every answer, anywhere in the app, it updates what it thinks you know, works out your chance to pass on test day, and chooses what to ask next.

**What it notices.** Right or wrong, time to answer, time to the first move, changes of mind, looking back and forth between answers, scrolling, time away from the app, time spent on the explanation, replays, opening the handbook, time of day, how long you have been going, and which rule cards you go over. All of it inside this app only. It never uses the camera, the microphone or your location. You can pause it, download it or erase it on the dashboard.

**How it learns.** Everything runs in the browser, right after each answer, in plain TypeScript without a machine learning library.

| Part | What it does | Method |
| --- | --- | --- |
| Memory | Keeps a chance that you know each fact, and lets it fade with time. A rule card you just read counts as practice, also on the revision day, and not as something you knew | Bayesian knowledge tracing, with answer time as evidence, and the FSRS-7 forgetting curve |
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
| Your instructor, as it runs in the app | 27.4 | 44% | 25.1 | 21% |
| Always the question that adds the most right now | 27.1 | 41% | 24.9 | 19% |
| Most asked questions first | 26.9 | 38% | 24.2 | 14% |
| Flashcards | 26.6 | 34% | 24.5 | 15% |
| The 20 tests in order | 26.4 | 35% | 24.3 | 17% |
| Weakest topic first | 26.0 | 30% | 23.9 | 13% |
| Random questions | 25.4 | 24% | 23.6 | 10% |

- The lead over the tests in order was 1.0 points, and 0.8 in the second group.
- Most of the gain comes from the memory model and the eight strategies. Deep Q-learning adds at most 0.1 points to that.
- The neural network predicts answers about as well as the simpler models, not better. It gets more say only if it reads you better.

**Is the forecast honest?** For the same two kinds of learners, this is the average chance to pass that it gave, the true one, and how often the true one was inside the likely range. The first rows are drives with the instructor, the others the plan on its own.

| When | Said | True | In the range | Second group: said | True | In the range |
| --- | --- | --- | --- | --- | --- | --- |
| After 40 answers | 13% | 14% | 87% | 10% | 6% | 92% |
| After 100 answers | 19% | 20% | 92% | 12% | 8% | 95% |
| After 200 answers | 30% | 32% | 95% | 19% | 12% | 96% |
| After 400 answers | 48% | 52% | 94% | 31% | 22% | 97% |
| The plan, after day 1 | 14% | 15% | 91% | 7% | 4% | 89% |
| The plan, after day 2 | 26% | 27% | 91% | 12% | 6% | 86% |
| The plan, after day 3 | 38% | 40% | 98% | 19% | 7% | 87% |
| The plan, after day 4 | 57% | 62% | 95% | 29% | 17% | 85% |
| The plan, after day 5 | 63% | 66% | 95% | 30% | 19% | 83% |
| The plan, after day 6 | 67% | 69% | 95% | 31% | 22% | 84% |
| The plan, after day 7 | 71% | 72% | 95% | 33% | 25% | 85% |
| The plan, after day 8 | 75% | 74% | 95% | 34% | 28% | 86% |

- For learners like the ones used for training it was within 6 points of the truth every time.
- For the second group it was too hopeful, by up to 12 points right after the revision day and 9 after 400 answers. If you forget faster than most, take the lower end of the range seriously.
- The range is wide on purpose, mostly 25 to 80 points, so that it holds for both groups. One forecast is a rough guide, and its direction over days says more.
- The plan itself: with the first 96 rules and no revision day, 32% of these learners would pass at its end. With 144 rules and the revision day it is 74%. In the second group it went from 11% to 28%.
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
- A page that was opened before an update cannot overwrite what the updated app saved. It keeps its own work and adds it after a reload. Raise `APP` in `src/lib/version.ts` when saved progress gets something that older versions would drop.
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

Going back to a version without the revision day? It cannot open a revision that someone is in the middle of. End those first:

```sql
update users set state = state - 'session', state_rev = state_rev + 1 where state->'session'->>'kind' = 'review';
```

Preview builds have a database of their own, so live accounts are not there. They create missing tables and fill an empty question bank, but never replace questions that are already there.

## Where things are

- `src/data/` has the 144 rules and their questions, one file per topic. A rule is a list of bullet points, with the words that matter between `**`. `hard.ts` has two exam-level questions per rule, or four for the ones in every test, each with a note on the tempting mistake. In a three-choice question the first answer is the right one. The app shuffles them.
- `src/lib/engine.ts` picks questions, records answers, builds tests and queues coaching. It has no UI code.
- `src/lib/account.ts` keeps progress and the log in the browser and sends them to the server. `merge.ts` combines work from two devices.
- `server/` has the API and the table definitions. `api/[action].ts` is the Vercel entry point.
- `bank/` has the 18 topics, 345 facts and 479 questions from the 20 tests. `bank/links.ts` ties the 144 rules to those facts. `server/seed.ts` copies the bank into Postgres, and the app loads it from there.
- `src/brain/` has the instructor's models, with no UI code. `sim.ts` has the simulated learners used for training and testing.
- `src/lib/instructor.ts` connects the models to the app: it hears every answer, saves, and catches up with other devices. `src/lib/signals.ts` measures how a question is answered, and `server/signals.ts` checks and stores it.
- `src/styles.css` starts with the colors of both themes. Use those names and not fixed colors, except for things that look the same day and night, such as road signs.
- `src/ui/` has the drawings and question cards, and `src/ui/charts/` the dashboard's charts. `src/screens/` has the pages.

To add a question, add it to the end of a rule's or fact's list. Question ids come from their position, so inserting one in the middle would change saved progress. For the same reason the stops of the plan keep their ids in `src/lib/engine.ts`: revision is 8 there, although it is the fourth day.

To add a rule, add it to the end of its topic, give it two questions in `hard.ts`, and add it to `bank/links.ts`. Keep the six topics the same size. What comes up in every test is `ON_EVERY_TEST` in `engine.ts`, and it needs a different exam-level question for each of the four.

## Sources

Rules follow the *California Driver's Handbook* (DL 600, 2025 edition), with four updates: clean-air decals for carpool lanes ended on September 30, 2025, the "slow down, move over" law was widened on January 1, 2026 (AB 390), and two things change on January 1, 2027: a five-step belt check for children from 8 to 15 starts (AB 435), and DMV stops suspending licenses for a missed traffic court date (AB 2746).

> California Driver's Handbook, California Department of Motor Vehicles, licensed under CC BY-NC 4.0.

That license is for non-commercial use, so keep this project non-commercial. Questions and explanations are rewritten for practice.

DMV states an 80% pass mark. It does not list the number of questions for a first license on its current pages. 36 is the number usually reported for applicants 18 and over.

This is an independent study tool. It is not run or approved by the DMV.
