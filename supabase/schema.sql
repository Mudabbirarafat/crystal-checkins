-- Crystal Check-ins — database schema
--
-- Run this once against a fresh Supabase project:
--   Dashboard -> SQL Editor -> New query -> paste -> Run
--
-- There is exactly one table. The brief asks for "one row per monthly review:
-- scores, comment, employee, timestamp", and that is what this is.
--
-- There is deliberately no `employees` table. The people list is hardcoded in
-- src/lib/directory.ts because the brief says hardcoded users are fine, and
-- copying that list into Postgres as well would create two sources of truth
-- that drift the first time someone joins the team. A foreign key would buy
-- referential integrity, but the only process that writes here already
-- validates employee_id against the same in-code directory and refuses ids
-- that are not one of the manager's own reports. When this grows real
-- authentication, `employees` becomes a table and these columns become
-- foreign keys — see docs/AI_NOTE.md.

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),

  -- Who the review is about, and who wrote it. Both are ids from
  -- src/lib/directory.ts.
  employee_id uuid not null,
  reviewer_id uuid not null,

  -- The month under review, stored as its first day: 2026-11-01 means
  -- "November 2026". A review written on 3 December covers November, so the
  -- period is a property of the work, not of the writing — created_at records
  -- the writing separately.
  period_month date not null,

  -- The three dimensions from the brief. smallint, not int: the range is 1-5
  -- and the check constraint is the real guard. Constraints live here as well
  -- as in Zod because the application is not the only thing that can ever
  -- write to a database.
  output_quality smallint not null check (output_quality between 1 and 5),
  attendance smallint not null check (attendance between 1 and 5),
  teamwork smallint not null check (teamwork between 1 and 5),

  -- The written feedback. The 25-character floor matches COMMENT_MIN in
  -- src/lib/validation.ts; it stops an empty submit, nothing more. Feedback
  -- *quality* is the AI reviewer's job and it advises rather than blocks.
  comment text not null check (char_length(btrim(comment)) >= 25),

  -- What the AI reviewer said about this comment at the moment it was
  -- submitted: verdict, issues, strengths, questions, and whether the model or
  -- the offline fallback produced it.
  --
  -- Kept for two reasons. First, audit: if a manager submitted a review the
  -- tool had flagged as vague, that is worth being able to see. Second,
  -- measurement: this column is the only way to ever answer "do coached
  -- reviews actually come out better than uncoached ones?", which is the
  -- evaluation this prototype does not yet have.
  ai_check jsonb,

  created_at timestamptz not null default now(),

  -- One review per person per month. This is the constraint that makes the
  -- employee timeline trustworthy: a double submit updates the existing row
  -- (the app upserts on this key) instead of producing two Novembers.
  constraint reviews_one_per_employee_month unique (employee_id, period_month),

  -- Belt and braces on the period convention above. Without this, a stray
  -- 2026-11-14 would sort and group correctly but break the unique
  -- constraint's meaning.
  constraint reviews_period_is_first_of_month
    check (date_part('day', period_month) = 1)
);

-- The employee timeline is the hottest read in the app: "every review for one
-- person, newest first". This index serves it directly, and also serves the
-- AI reviewer's lookup of the previous few months.
create index if not exists reviews_employee_period_idx
  on public.reviews (employee_id, period_month desc);

-- The manager dashboard asks "which of my reports have I already done this
-- month?", which is a scan by reviewer and period.
create index if not exists reviews_reviewer_period_idx
  on public.reviews (reviewer_id, period_month desc);

-- Row Level Security on, with no policies at all.
--
-- That combination means the anon key can read and write nothing: with RLS
-- enabled, access is denied unless a policy allows it, and there are no
-- policies. The service_role key bypasses RLS and is the only credential this
-- app uses — it lives in the server environment and never reaches a browser.
--
-- The usual alternative is anon-key-in-the-browser plus policies written
-- against auth.uid(). That is not available here: the login is hardcoded, so
-- auth.uid() is always null and any policy permissive enough to work would be
-- permissive enough to expose every review to anyone with the public key.
-- Authorisation therefore runs in the server layer (see canReview() in
-- src/lib/directory.ts) and this setting makes sure there is no second,
-- unguarded way in.
alter table public.reviews enable row level security;

comment on table public.reviews is
  'One monthly performance check-in per employee per month. Written only by the employee''s own manager, through the server; RLS is on with no policies so the anon key cannot reach it.';
