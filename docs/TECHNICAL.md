# Crystal Check-ins — technical document

Monthly 1–5 performance check-ins for a ~20 person team, with an AI reviewer
that reads a manager's draft before it is submitted.
Next.js 15 · TypeScript · Supabase (Postgres) · Google Gemini Flash Lite · Vercel.

Live: <https://crystal-checkins-pi.vercel.app>

## Architecture

```
Browser ──► Next.js (Vercel, Node runtime)
            │  server components   render the dashboards and the timeline
            │  route handlers      /api/session  /api/review-check  /api/reviews
            │
            ├──► Supabase Postgres      service_role key, server-side only
            └──► Gemini 2.x/3.x Flash   one POST, 8s timeout, offline fallback
```

**The browser never talks to Supabase or to Gemini.** Both keys live in the
server environment and neither is `NEXT_PUBLIC_`. That is a deliberate
departure from the usual "anon key in the browser + RLS policies" Supabase
pattern, forced by the brief's hardcoded login: RLS policies are written
against `auth.uid()`, and with no Supabase Auth there is nothing to populate
it, so any workable policy would reduce to "allow everyone". Instead RLS is
**enabled with no policies** — the anon key can read nothing — and
authorisation runs in one place in the server layer: `canReview(reviewerId,
employeeId)` in `src/lib/directory.ts`, checked on every write because the
employee id arrives in a request body, not just from a dropdown.

The honest cost: authorisation is in application code rather than in the
database. With real authentication it belongs back in RLS.

**Login** is hardcoded, as the brief allows — 22 people in `directory.ts`, one
shared demo password, no users table. The one thing added is an HMAC signature
on the session cookie, so `crystal_session=<a colleague's uuid>` cannot be
hand-edited into reading that colleague's reviews. Fifteen lines; performance
reviews are the wrong record to leave open.

## Data model

One table. The brief asks for "one row per monthly review: scores, comment,
employee, timestamp".

```sql
reviews (
  id              uuid primary key,
  employee_id     uuid not null,          -- an id from directory.ts
  reviewer_id     uuid not null,
  period_month    date not null,          -- 2026-11-01 = "November 2026"
  output_quality  smallint not null check (between 1 and 5),
  attendance      smallint not null check (between 1 and 5),
  teamwork        smallint not null check (between 1 and 5),
  comment         text not null check (char_length(btrim(comment)) >= 25),
  ai_check        jsonb,                  -- the verdict the manager was shown
  created_at      timestamptz not null default now(),
  unique (employee_id, period_month),
  check (date_part('day', period_month) = 1)
)
```

Three decisions behind it:

- **`period_month` is the month reviewed, not the date written.** A review
  filed on 3 December covers November; `created_at` records the writing
  separately. Months are handled as `YYYY-MM-01` strings throughout, never
  `Date` objects — `new Date("2026-11-01")` is midnight UTC, which is October
  in Delhi.
- **`unique (employee_id, period_month)`** is what makes the employee timeline
  trustworthy. Writes upsert on it, so correcting November produces one
  corrected November rather than a second one.
- **No `employees` table.** The people list is hardcoded per the brief;
  duplicating it into Postgres would create two sources of truth that drift the
  first time someone joins. The only writer already validates `employee_id`
  against that list.

`ai_check` stores what the tool told the manager. It is the only way to ever
answer "do coached reviews come out better than uncoached ones?" — the
evaluation this prototype does not have.

## The AI integration

**The problem it solves.** The scores are the easy part. The comment is where
the value is, and the comment is what managers write badly at 11pm on review
day — "Good month, keep it up" against a Teamwork score of 2. Nobody is in the
room to notice. An employee reads it and learns nothing; the data the whole
tool rests on is already worthless by the time it is stored.

**What it does.** When the manager presses *Check this review*, the draft goes
to Gemini Flash Lite along with the three scores they just entered and that
person's last four reviews. It returns structured JSON — up to three typed
issues, what the draft already does well, and up to three questions — which
renders as an advisory panel beside the submit button.

Three of the six issue types are the reason this belongs inside this tool
rather than in any chat window:

| Issue | Needs |
| --- | --- |
| `contradicts_score` | the scores *just entered*, next to the text |
| `repeats_previous` | this employee's previous months |
| `missing_dimension` | which dimension was scored at an extreme |

**It asks questions; it never writes feedback.** The system instruction forbids
suggested wording outright, and `tests/ai-prompt.test.ts` asserts that line is
still there. Generated feedback would be a model's sentences about a real
person's career, signed by their manager — and it is exactly the "AI-generated
filler" the brief names as decoration.

**It advises; it never blocks.** Submit is never disabled by a verdict. A
manager who has read the issues and submits anyway was in the room and the
model was not — and a quality gate's reliable outcome is padding written to get
past it, which is the behaviour this is meant to reduce.

**Engineering around the model.** Four passes, each with one job.

*Decode.* Gemini is called with `responseMimeType: application/json` and a
`responseSchema`, so the shape is constrained at decode time rather than
requested politely.

*Parse* (`ai/parse.ts`). Shape is still not contents: unknown issue types
dropped, duplicates collapsed, the verdict re-derived from the surviving issues
so the badge can never disagree with the list beneath it.

*Reconcile* (`ai/reconcile.ts`). The model's claims are checked against data
the app already holds. In testing the real weakness was not malformed JSON but
confident, well-formed, false claims — `missing_dimension` raised for a score
of 4, `repeats_previous` raised against a draft that repeated nothing. The
scores are in the draft and the previous comments are in the history, so a
claim they contradict is dropped and the verdict recomputed. It only removes;
it never invents an issue and never rewrites the model's wording. A reviewer
that flags a genuinely good comment is worse than no reviewer, because the
manager stops reading the panel.

*Merge.* The offline guard's one measured finding, a near-verbatim repeat, is
folded back in when the model missed it.

**Model choice was measured, not assumed.** On the same draft and prompt:
`gemini-3.6-flash` 22.2s (thinking low), 24.9s (minimal), 27.4s (default);
`gemini-3.1-flash-lite` **1.7s**, same verdict and issue count. The judgement
being asked for is reading comprehension, not reasoning, so the thinking budget
bought nothing and cost roughly fifteen times the wait. The model id is an
environment variable because Google retires models for newly created keys, so a
dead model is a config change rather than a deploy.

An 8-second timeout bounds the wait. On any failure — no key, 429, 503,
nonsense — a deterministic offline guard answers instead, labelled on screen as
a reduced check.

197 unit tests, no network and no API key required; the model call is injected.
A separate live suite (`npm run ai:smoke`) makes real calls before a deploy,
and `tests/live/inspect.test.ts` prints what the model actually said, so a
prompt change can be judged on its output rather than on a pass/fail.
