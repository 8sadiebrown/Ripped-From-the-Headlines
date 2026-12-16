# Ripped From the Headlines

A daily intro-economics assignment, ripped from the news. One featured story each day, in the spirit of a professor's "Ripped from the Headlines" homework: read the article, answer a few questions, and move the curves. Students keep a streak. Teachers see who finished, what they wrote, and a separate list for extra practice.

Micro is the main focus, about seven of every ten editions, in the order of the course notes: supply and demand, ceilings, floors and quotas, elasticity, perfect competition, monopoly, monopolistic competition, and measures of monopoly power. Those assignments include a graph. Macro editions, on recessions, the Fed, and fiscal policy, have no graphs. They ask what the news means for the economy, what the Fed should do, and what fiscal policy should do.

## How it works

Each morning a scheduled job calls `GET` or `POST /api/cron/daily` with `Authorization: Bearer $CRON_SECRET`. The job:

1. Reads public RSS feeds (NPR business and economy, CNBC economy, Federal Reserve press, BLS, BBC business, plus Google News queries that surface Reuters and AP).
2. Keeps the items that look like intro economics and stores them.
3. Picks a story with enough text, aiming for about 70 percent micro editions and 30 percent macro.
4. Asks Gemini (`GEMINI_MODEL`, default `gemini-3.5-flash-lite (falls back to gemini-3.1-flash-lite)`) for one assignment.
5. Checks the JSON against a strict schema. Summaries and headlines may not contain a number that is not in the article. Off-topic stories are skipped. The next story is tried.
6. Publishes that assignment as the day's headline. Calling the route again the same day does not replace a live edition.

Students see one featured assignment, a streak, and a results screen when they finish. The archive is a calendar and a list. A missed day can be played later. The first finish is the official one. A redo does not change that score or the streak.

**Generate more** builds another set from a stored story. Generated sets are cached and reused. Each account can start 3 new Gemini generations a day. Opening a set that already exists does not count. Extra completions show on the teacher dashboard separately from the daily assignment.

Short answers can request AI feedback. It is labeled as AI feedback. A teacher grade replaces it as the grade that counts.

If `GEMINI_API_KEY` is missing, the app still runs on labeled sample editions from real past events. Micro samples include the March 2018 steel tariff (a tariff wedge) and California's $20 fast-food minimum wage (a price floor). Macro samples, with no graphs, include the June 2022 CPI and the March 22, 2023 funds-rate decision. Sample days follow the same roughly 70/30 split.

## Stack

Next.js App Router, TypeScript, and `@libsql/client`. `DATABASE_URL=file:./data/ripped.db` is the local SQLite file. A `libsql://` Turso URL with `DATABASE_AUTH_TOKEN` uses the same code.

## Setup

```bash
cp .env.example .env.local
npm install
npm test
npm run dev
```

Open http://localhost:3000. Create a teacher account, create a class, and copy the join code. Create a student account and join. Anyone studying without a class can pick "I'm on my own" at sign-up and go straight to today's headline; they can join a class later with a code from the Progress page.

| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Optional. Without it, sample editions are used. |
| `GEMINI_MODEL` | Default `gemini-3.5-flash-lite (falls back to gemini-3.1-flash-lite)`. |
| `DATABASE_URL` | `file:./data/ripped.db` or a Turso `libsql://` URL. |
| `DATABASE_AUTH_TOKEN` | Turso token. Leave empty for a local file. |
| `AUTH_SECRET` | Signs the session cookie. Required in production. Dev uses a built-in fallback. |
| `CRON_SECRET` | Bearer token for `/api/cron/daily`. |
| `ASSIGNMENT_TZ` | Calendar day for "today". Default `America/New_York`. |

The app stores a student's name and email, a password hash, and submitted work. See the in-app privacy note. AI feedback sends the short answer and rubric to Gemini only when a student asks.

## Deploy on Vercel

1. Import the repo and set the environment variables above. Use a Turso database for `DATABASE_URL` and `DATABASE_AUTH_TOKEN`.
2. `vercel.json` schedules `/api/cron/daily` at 11:15 UTC (morning in the eastern United States). Vercel sends `Authorization: Bearer $CRON_SECRET` when `CRON_SECRET` is set.
3. An external cron can call the same route:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://your-app.vercel.app/api/cron/daily
```

The route returns 401 without the secret. If the Gemini key is missing it still stores articles and leaves the labeled sample edition in place.

## Tests

```bash
npm test
```

`tests/grade.test.ts` covers the market grader, including E1 and E2. `tests/validate.test.ts` covers the assignment schema, including invented numbers, off-topic stories, and the rule that macro editions have no graphs. `tests/focus.test.ts` covers the 70/30 split. `tests/streak.test.ts` covers the daily streak.

## Graphs

Micro assignments use an SVG diagram: supply and demand, a competitive firm (P = MR, MC, ATC), or a monopoly (demand, MR, MC, ATC). Students drag with a pointer or use the buttons. They mark E1 at the original intersection and, after a shift or a wedge, E2 at the new one. Dotted lines drop to the axes as P1, Q1, P2, and Q2. A binding floor, ceiling, or quota labels quantity demand, quantity supply, and the shortage or surplus. A tax or tariff wedge labels the price buyers pay and the price sellers receive, and shades deadweight loss. The grader checks the shift, the control, the wedge, E1, and E2 against the correct new intersection. Macro assignments do not ask students to draw a diagram.
