# Crystal Check-ins

Monthly performance check-ins for a ~20 person team. Managers score each report
1–5 on Output Quality, Attendance and Teamwork and write the feedback that goes
with it; everyone else sees their own history as a timeline.

Before a manager submits, an **AI reviewer reads the draft against the scores
they just entered and the last few months of that person's reviews**, and tells
them what an employee reading it would still not know. It asks questions. It
never writes the feedback.

## Open it

**<https://crystal-checkins-pi.vercel.app>**

**Password: `crystal2026`** — the same one for everybody. Pick a name from the
dropdown, type the password, and you are in. There is nothing to install, no
account to create and no invite to wait for.

| Sign in as | You get | Worth seeing |
| --- | --- | --- |
| **Priya Raghavan** | the manager view | her ten reports, then open **Chen Wei** |
| **Chen Wei** | the employee view | six months of his own scores and feedback |

Start with **Priya Raghavan → Chen Wei**. His November comment reads "Good
month overall. Keep it up." against a Teamwork score of 2, which is the case
the AI reviewer exists for: press **Check this review** and it will tell you,
in about two seconds, exactly what an employee reading that would still not
know.

The password is in this public README on purpose. Everyone in the demo is
fictional and every review in it was generated, so there is nothing here to
protect, and a reviewer should not have to hunt through a document to see the
thing working. A real deployment would not do this — see `.env.example`.

## The rest of the submission

- **One-page technical document:** [`docs/TECHNICAL.md`](docs/TECHNICAL.md)
- **Why the AI is used this way, and what I would improve:**
  [`docs/AI_NOTE.md`](docs/AI_NOTE.md)

---

## Running it locally

```bash
npm install
cp .env.example .env     # then fill in the four blanks
npm run dev              # http://localhost:3000
```

### The four things `.env` needs

| Variable | Where it comes from |
| --- | --- |
| `SUPABASE_URL` | Supabase dashboard → Project Settings → Data API |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase dashboard → Project Settings → API Keys |
| `GOOGLE_API_KEY` | <https://aistudio.google.com/apikey> — free tier, no card |
| `SESSION_SECRET` | any long random string (`openssl rand -hex 32`) |

`DEMO_PASSWORD` and `GEMINI_MODEL` have working defaults in `.env.example`.

**The app runs without `GOOGLE_API_KEY`.** The AI reviewer degrades to a
reduced offline check and says so on screen, rather than disappearing or
blocking submission. That is deliberate — see `docs/AI_NOTE.md`.

### Setting up the database

Two files in `supabase/`:

```bash
# 1. Schema — paste supabase/schema.sql into the Supabase SQL editor and run it.
#    One table, two indexes, RLS on.

# 2. Six months of history for the team
npm run db:seed
```

`npm run db:seed` upserts `supabase/seed.json`, so running it twice is a no-op.
If you would rather not run a script against the database, `supabase/seed.sql`
is the same data as plain SQL for the dashboard editor.

The seed is **generated, not hand-written** — `node scripts/generate-seed.mjs`
rebuilds both files deterministically. It is shaped rather than random, because
the AI reviewer reads a person's history and a demo against an empty table
shows the feature at its weakest. Three cases are planted:

| Person | What they demonstrate |
| --- | --- |
| **Chen Wei** | Output steady at 4–5 while teamwork slides 4 → 2 over six months. The trend a timeline alone hides. |
| **Qiang Liu** | The same review pasted three months running, then twice reworded. Both exact and near repeats. |
| **Tanvi Joshi** | No reviews at all — the first-review path and the empty state. |

### Signing in

Hardcoded users, as the brief allows — `src/lib/directory.ts`. Pick a name,
enter `DEMO_PASSWORD`. Two managers with ten reports each:

- **Priya Raghavan** — engineering (Aarav … Jasleen)
- **Daniel Osei** — operations (Kavya … Tanvi)

Any of the twenty others lands on their own timeline.

### Seeing the AI reviewer do something interesting

1. Sign in as **Daniel Osei** → open **Qiang Liu**.
2. Paste his October comment into November — it is right there in the sidebar.
3. Press **Check this review**.

Then try the opposite: sign in as **Priya Raghavan**, open **Chen Wei**, score
Teamwork 2 and write *"Good month overall, keep it up."* The check has his
scores, his five previous months, and a comment that matches neither.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server on :3000 |
| `npm run build` | Production build |
| `npm test` | 197 unit tests, no network and no API key needed |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run db:seed` | Load six months of history into Supabase |
| `npm run ai:smoke` | One real Gemini call, to check a key works |

## Layout

```
src/
  app/
    login/                  pick a name, enter the shared password
    manager/                the manager's reports, and who is outstanding
    manager/[employeeId]/   the review form + the AI check panel
    me/                     an employee's own timeline and trend
    api/session/            sign in / sign out
    api/review-check/       POST a draft, get a verdict (writes nothing)
    api/reviews/            POST a review (upsert, one per person per month)
  lib/
    directory.ts            the 22 hardcoded people + who may review whom
    period.ts               month arithmetic on YYYY-MM-01 strings
    reviews.ts              every query against the reviews table
    session.ts              the signed cookie
    supabase.ts             the server-only client
    validation.ts           Zod schemas for every request body
    ai/
      prompt.ts             the system instruction and the prompt builder
      gemini.ts             one POST to Gemini, with a timeout
      parse.ts              validating what the model sent back
      offline.ts            the deterministic guard, for when it is unreachable
      check.ts              orchestration: guard, model, merge
  components/               score badge, trend chart, timeline, check panel
supabase/                   schema.sql, seed.sql, seed.json
scripts/                    seed generator, seeder, Gemini smoke test
tests/                      197 unit tests
docs/                       the two written submission documents
```

## Tests

197 tests, `npm test`. They run with no network and no API key: the Gemini call
is injected (`CheckDeps` in `src/lib/ai/check.ts`), so the orchestration — model
succeeds, model times out, model returns nonsense, model missed a repeat the
offline guard measured — is all exercised offline.

The parts worth testing here are the ones where the model is *not* trusted:
`tests/ai-parse.test.ts` covers eleven ways a response can be malformed, and
`tests/ai-check.test.ts` covers every path through the fallback.

`tests/ai-reconcile.test.ts` covers the layer that checks the model's claims
against the scores and the history, and drops the ones they contradict — the
failure that actually showed up in testing was not malformed JSON but
well-formed, confident, false claims.

### The live suite

```powershell
npm run ai:smoke
```

Real calls to the real API, so it needs `GOOGLE_API_KEY` and it is deliberately
**not** part of `npm test` — that suite has to pass on a laptop with no key and
must never fail because someone's quota ran out. Two files:

- `tests/live/gemini.test.ts` asserts behaviour: a vague comment is flagged, a
  specific one is not, a pasted previous comment is caught, and the model never
  returns feedback for the manager to paste.
- `tests/live/inspect.test.ts` asserts almost nothing and *prints* what the
  model said for four drafts. It exists because a prompt change is judged on
  its output, not on a pass/fail, and both false positives that `reconcile.ts`
  now catches were found by reading this output and noticing it was wrong.
