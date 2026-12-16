/**
 * Generates supabase/seed.sql — six months of history for the team.
 *
 *   node scripts/generate-seed.mjs
 *
 * Why generate it rather than hand-write 100+ INSERTs: the seed is not
 * decoration. The AI reviewer reads an employee's previous months to judge
 * repetition and score movement, so a demo against an empty table shows the
 * feature at its weakest. Generating the history means it can be *shaped* —
 * someone with a quietly declining teamwork score, a manager who has pasted
 * the same sentence three months running — so the behaviour worth looking at
 * is reachable in the hosted demo without typing six months of fixtures first.
 *
 * Deterministic: the same seed produces the same SQL every run, so the file in
 * git and the file this prints are the same file, and a reviewer can rerun it
 * to confirm that.
 */

import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");

/* ------------------------------------------------------------------ *
 * Deterministic PRNG (mulberry32). Node's Math.random cannot be seeded.
 * ------------------------------------------------------------------ */
function mulberry32(seed) {
  let a = seed;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const random = mulberry32(20261101);
const clamp = (n) => Math.max(1, Math.min(5, n));

/**
 * Pick from a bank, preferring lines that have been used least across the
 * whole seed and never reusing one for the same person.
 *
 * Without this the same sentence ends up credited to three different people,
 * which anyone reading the seeded data notices immediately and which makes
 * the history look like what it is. There are more reviews than bank entries,
 * so some reuse is unavoidable; spreading it is the best available.
 */
const globalUses = new Map();

function pick(list, usedByPerson) {
  const fresh = list.filter((line) => !usedByPerson.has(line));
  const candidates = fresh.length > 0 ? fresh : list;

  let best = Number.POSITIVE_INFINITY;
  for (const line of candidates) {
    best = Math.min(best, globalUses.get(line) ?? 0);
  }
  const leastUsed = candidates.filter(
    (line) => (globalUses.get(line) ?? 0) === best,
  );

  const chosen = leastUsed[Math.floor(random() * leastUsed.length)];
  globalUses.set(chosen, (globalUses.get(chosen) ?? 0) + 1);
  usedByPerson.add(chosen);
  return chosen;
}

/* ------------------------------------------------------------------ *
 * People. Ids must match src/lib/directory.ts exactly.
 * ------------------------------------------------------------------ */
const PRIYA = "11111111-1111-4111-8111-000000000001";
const DANIEL = "11111111-1111-4111-8111-000000000002";

const e = (n) => `22222222-2222-4222-8222-${String(n).padStart(12, "0")}`;
const o = (n) => `33333333-3333-4333-8333-${String(n).padStart(12, "0")}`;

/**
 * Each person gets a base level per dimension and a drift per month, so the
 * history reads as a trajectory rather than noise. `story` marks the ones
 * planted to make a specific behaviour demonstrable.
 */
const PROFILES = [
  // Priya's engineers
  { id: e(1), manager: PRIYA, name: "Aarav Mehta", base: [4, 4, 4], drift: [0.1, 0, 0.1], kind: "solid" },
  { id: e(2), manager: PRIYA, name: "Beatriz Carvalho", base: [5, 4, 5], drift: [0, 0, 0], kind: "strong" },
  { id: e(3), manager: PRIYA, name: "Chen Wei", base: [4, 4, 4], drift: [0, -0.1, -0.42], kind: "declining_teamwork", story: true },
  { id: e(4), manager: PRIYA, name: "Deepa Nair", base: [3, 5, 4], drift: [0.22, 0, 0], kind: "improving" },
  { id: e(5), manager: PRIYA, name: "Emeka Obi", base: [4, 3, 4], drift: [0, 0.2, 0], kind: "attendance_recovering" },
  { id: e(6), manager: PRIYA, name: "Farah Siddiqui", base: [4, 4, 3], drift: [0, 0, 0.18], kind: "solid" },
  { id: e(7), manager: PRIYA, name: "Gautam Pillai", base: [3, 4, 3], drift: [0.1, 0, 0.1], kind: "middling" },
  { id: e(8), manager: PRIYA, name: "Hana Yildiz", base: [5, 5, 4], drift: [0, 0, 0], kind: "strong" },
  { id: e(9), manager: PRIYA, name: "Ibrahim Konate", base: [2, 4, 3], drift: [0.3, 0, 0.1], kind: "improving" },
  { id: e(10), manager: PRIYA, name: "Jasleen Kaur", base: [4, 4, 5], drift: [0, 0, 0], kind: "solid" },

  // Daniel's operations team
  { id: o(1), manager: DANIEL, name: "Kavya Reddy", base: [4, 5, 4], drift: [0, 0, 0], kind: "solid" },
  { id: o(2), manager: DANIEL, name: "Lucas Moreau", base: [3, 3, 4], drift: [0.1, -0.2, 0], kind: "attendance_slipping" },
  { id: o(3), manager: DANIEL, name: "Mariam Haddad", base: [4, 4, 4], drift: [0.12, 0, 0], kind: "solid" },
  { id: o(4), manager: DANIEL, name: "Nikhil Barve", base: [3, 4, 3], drift: [0.2, 0, 0.1], kind: "improving" },
  { id: o(5), manager: DANIEL, name: "Olga Petrova", base: [5, 4, 4], drift: [0, 0, 0], kind: "strong" },
  { id: o(6), manager: DANIEL, name: "Pedro Alvarez", base: [4, 4, 5], drift: [0, 0, 0], kind: "solid" },
  // The copy-paste case: Daniel writes Qiang the same review every month.
  { id: o(7), manager: DANIEL, name: "Qiang Liu", base: [4, 4, 4], drift: [0, 0, 0], kind: "copy_paste", story: true },
  { id: o(8), manager: DANIEL, name: "Ritika Sharma", base: [4, 3, 4], drift: [0, 0.15, 0], kind: "middling" },
  { id: o(9), manager: DANIEL, name: "Samuel Mwangi", base: [3, 4, 4], drift: [0.15, 0, 0], kind: "middling" },
  // No history at all: demonstrates the first-review path and the empty state.
  { id: o(10), manager: DANIEL, name: "Tanvi Joshi", base: [4, 4, 4], drift: [0, 0, 0], kind: "new_joiner", months: 0, story: true },
];

/* ------------------------------------------------------------------ *
 * Comment banks.
 *
 * A mix on purpose. Roughly a third are genuinely specific, a third are the
 * well-meaning-but-empty kind that real check-in tools fill up with, and a
 * third sit in between. If every seeded comment were excellent, the AI
 * reviewer would have nothing to be right about in a demo; if every one were
 * terrible, the history would not read as a real team's.
 * ------------------------------------------------------------------ */
const SPECIFIC_HIGH = [
  "Took the September invoicing backlog from 340 open items to under 20 in three weeks, and wrote up the matching rules so the next person does not start from scratch. Kept the daily standups short and useful throughout.",
  "Caught the duplicate-charge bug in the settlement job before it reached customers — that was a quiet, careful read of a log nobody asked them to read. Also covered two days of Hana's on-call without being asked.",
  "Shipped the supplier portal rewrite a week early with no rollback. The handover document was good enough that support stopped escalating portal questions to engineering entirely.",
  "Ran the warehouse stocktake single-handed when two people were out sick, and still filed the variance report on the Monday. Flagged the mislabelled pallets rather than quietly fixing them, which was the right call.",
  "Rewrote the onboarding checklist after watching two new starters get stuck on the same step. Three people have used it since and none of them needed help.",
  "Spotted that the weekly exception report had been silently empty since the schema change in July, and fixed it the same afternoon. Nobody else had noticed in two months.",
  "Led the move to the new carrier API without a single missed shipment, including the weekend cutover. Wrote the rollback plan first, which is why the one failure on Sunday night cost us ten minutes instead of a day.",
  "Mentored Ibrahim through his first production incident rather than taking the keyboard off him. Slower that night, much faster the next time it happens.",
  "Turned the quarterly audit prep from a two-week scramble into a half-day checklist. Finance asked who did it, which does not happen often.",
  "Volunteered to own the on-call rota after months of it drifting, and has run it fairly since — including taking the Diwali week themselves.",
];

const SPECIFIC_MID = [
  "Solid month. The reconciliation work landed on time, though the first version missed the partial-refund case and needed a second pass. Next month I would like to see the edge cases listed before the work starts, not after review.",
  "Good delivery on the carrier integration. Two of the four tickets came back from QA for the same missing validation — worth a self-check against the acceptance criteria before moving a ticket to review.",
  "Handled a difficult week with the vendor escalation calmly. Documentation is still thin: the runbook for the nightly job has not been touched since July and someone else will need it eventually.",
  "Picked up the reporting work at short notice and got it out. The numbers were right but the format changed without telling the finance team, which cost them an afternoon. Worth a heads-up next time.",
  "Steady on the day-to-day queue. I would like to see them volunteer for one piece of work outside the queue next month — the stocktake automation would suit them.",
  "The dashboard rebuild looks good and the stakeholders are happy. It ran two weeks over because the data model was settled late; starting with the schema next time would avoid most of that.",
  "Reliable throughout a messy month. They raise blockers clearly but tend to wait for the standup to do it, which can cost half a day — a message at the time is fine.",
  "Took on the supplier audit and got through it. The findings were right but the write-up assumed a lot of context the reader did not have; worth a second pass for the audience before sending.",
  "Consistent output and no missed deadlines. Where I would push is scope: they take the ticket as written rather than asking whether it is the right ticket.",
  "Covered the queue well while Mariam was away. Three of the handovers back to her were verbal only, which meant repeating work on the Monday.",
];

const SPECIFIC_LOW = [
  "Three late starts this month without notice, which left the morning dispatch short twice. We talked about it on the 14th and it has not recurred since. The work itself was fine when they were here.",
  "The pricing update went out with the wrong effective date and had to be rolled back. That was a check they own and did not do. We have added a second pair of eyes to that step for now.",
  "Missed two handovers to the afternoon shift, so the same two issues were worked twice. I would like the handover note written before leaving, not after.",
  "Quality slipped this month: four of nine reports needed rework for the same transposition error. Suggested they re-run the totals against the source before sending, and we will look at it again next month.",
  "Away for eight working days, five of which were unplanned. Understood, but it meant the quarter-end checklist moved to Kavya at short notice.",
  "The month was dominated by one escalation that should have taken a day and took nine. They did not ask for help until the Friday, by which point the customer had already called me.",
  "Two deadlines moved without telling anyone downstream, so the finance close slipped a day. The work was done well; the communication around it was not.",
  "Attendance has been irregular — six late starts and one no-show in four weeks. We have agreed a check-in at 9:15 each morning for the next month.",
];

const VAGUE = [
  "Good month overall. Keep it up.",
  "Solid contributor. No concerns from my side this month.",
  "Doing well. Continues to be a strong member of the team.",
  "Nothing to flag this month. Steady as always.",
  "Great attitude and always willing to help out. Pleasure to work with.",
  "Performance is where I would expect it to be. Keep doing what you are doing.",
  "Another good month. Thanks for all the hard work.",
];

/** The comment Daniel keeps pasting for Qiang. */
const COPY_PASTE =
  "Qiang had another reliable month. The analysis work was accurate and delivered on time, and he is always willing to pick up extra when the team is stretched. No concerns.";

/** Chen Wei's teamwork decline, written out month by month. */
const CHEN_COMMENTS = [
  "Strong delivery on the ingestion rewrite — it went in clean and the tests caught two regressions before release. Paired with Ibrahim on the tricky part, which Ibrahim said was the most useful day of his month.",
  "The migration work landed on time and well tested. Noticed he skipped both design reviews this month; I would rather he pushed back on the meeting than stopped turning up to it.",
  "Output is as good as ever — the caching change took a second off the median page load. Two colleagues have mentioned that pull request reviews from him have become short and sharp. Worth a conversation.",
  "Shipped everything he committed to. Did not attend the team retro again and left the on-call handover to Deepa without agreeing it first. The work is not the issue here.",
  "Technically this was his best month of the half: the scheduler fix was subtle and he found it quickly. But he has now missed four consecutive team sessions and Jasleen has stopped routing work through him because she cannot get a response. I have asked for a one-to-one.",
  "Good month overall. Keep it up.",
];

/* ------------------------------------------------------------------ *
 * Build
 * ------------------------------------------------------------------ */
const PERIODS = [
  "2026-06-01",
  "2026-07-01",
  "2026-08-01",
  "2026-09-01",
  "2026-10-01",
  "2026-11-01",
];

function scoresFor(profile, monthIndex) {
  return profile.base.map((base, dimension) => {
    const drifted = base + profile.drift[dimension] * monthIndex;
    // A little jitter so the lines are not ruler-straight, but not enough to
    // swamp the trajectory.
    const jitter = random() < 0.25 ? (random() < 0.5 ? -1 : 1) * 0.4 : 0;
    return clamp(Math.round(drifted + jitter));
  });
}

function commentFor(profile, monthIndex, scores, usedByPerson) {
  if (profile.kind === "copy_paste") {
    // Three identical months, then two near-identical, then one different —
    // so both the exact-repeat and the reworded-repeat cases are present.
    if (monthIndex < 3) return COPY_PASTE;
    if (monthIndex === 3) return COPY_PASTE.replace("another reliable", "another dependable");
    if (monthIndex === 4) return COPY_PASTE.replace("No concerns.", "Nothing to raise.");
    return "Qiang took over the carrier reconciliation when Lucas was out and found the duplicate-manifest problem that had been costing us about four hours a week. First time I have seen him push back on a process, and he was right to.";
  }

  if (profile.kind === "declining_teamwork") return CHEN_COMMENTS[monthIndex];

  const average = scores.reduce((a, b) => a + b, 0) / scores.length;

  // Roughly a third vague, weighted towards the uneventful months — which is
  // exactly when real managers write "good month, keep it up".
  if (random() < (average >= 4 ? 0.4 : 0.2)) return pick(VAGUE, usedByPerson);
  if (average >= 4.3) return pick(SPECIFIC_HIGH, usedByPerson);
  if (average <= 3) return pick(SPECIFIC_LOW, usedByPerson);
  return pick(SPECIFIC_MID, usedByPerson);
}

function sqlString(value) {
  return `'${value.replace(/'/g, "''")}'`;
}

const rows = [];
/** The same data as objects, for scripts/seed.mjs to insert over the API. */
const records = [];

for (const profile of PROFILES) {
  const months = profile.months ?? PERIODS.length;
  const usedByPerson = new Set();

  for (let i = 0; i < months; i += 1) {
    const period = PERIODS[i];
    const scores = scoresFor(profile, i);
    const comment = commentFor(profile, i, scores, usedByPerson);

    // Written a few days into the following month, which is when monthly
    // reviews actually get written.
    const writtenOn = `${period.slice(0, 8)}0${(i % 5) + 3}`;
    const nextMonth = new Date(`${period}T00:00:00Z`);
    nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
    const createdAt = `${nextMonth.toISOString().slice(0, 8)}${writtenOn.slice(8)}T09:${String(20 + (i * 7) % 39).padStart(2, "0")}:00Z`;

    rows.push(
      `  (${sqlString(profile.id)}, ${sqlString(profile.manager)}, ${sqlString(period)}, ${scores[0]}, ${scores[1]}, ${scores[2]}, ${sqlString(comment)}, ${sqlString(createdAt)})`,
    );

    records.push({
      employee_id: profile.id,
      reviewer_id: profile.manager,
      period_month: period,
      output_quality: scores[0],
      attendance: scores[1],
      teamwork: scores[2],
      comment,
      created_at: createdAt,
    });
  }
}

const sql = `-- Generated by scripts/generate-seed.mjs — do not edit by hand.
--
-- Six months of history (June–November 2026) for the 20 people in
-- src/lib/directory.ts, minus one deliberate new joiner with no history.
--
-- Shaped, not random. Three cases are planted so the AI reviewer has
-- something real to find in a demo:
--   * Chen Wei      — output steady, teamwork sliding 4 -> 2 across six months
--   * Qiang Liu     — the same review pasted three months running, then twice
--                     reworded, so both exact and near repeats are present
--   * Tanvi Joshi   — no reviews at all, for the first-review path
--
-- Rerunning this file is safe: it deletes only the seeded rows first.

delete from public.reviews
where period_month between '2026-06-01' and '2026-11-01';

insert into public.reviews
  (employee_id, reviewer_id, period_month, output_quality, attendance, teamwork, comment, created_at)
values
${rows.join(",\n")};
`;

mkdirSync(join(root, "supabase"), { recursive: true });
writeFileSync(join(root, "supabase", "seed.sql"), sql, "utf8");

// Two formats of one dataset. The .sql is for pasting into the Supabase SQL
// editor on a fresh project; the .json is what `npm run db:seed` inserts over
// the API, which is the path that does not involve a browser.
writeFileSync(
  join(root, "supabase", "seed.json"),
  `${JSON.stringify(records, null, 2)}\n`,
  "utf8",
);

console.log(
  `Wrote supabase/seed.sql and supabase/seed.json — ${rows.length} reviews across ${PROFILES.length} people.`,
);
