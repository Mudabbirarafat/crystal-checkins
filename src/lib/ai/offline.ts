import { COMMENT_MIN } from "../validation";
import type { CheckIssue, Review, ReviewCheck, ReviewDraft } from "../types";

/**
 * The offline guard.
 *
 * This runs when Gemini cannot be reached — no key configured, rate limit,
 * timeout, a 503. It is not a reimplementation of the model and it does not
 * pretend to be: it catches the three defects that can be found with string
 * comparison, and its results are tagged `source: "local"` so the UI can tell
 * the manager that the full check did not run.
 *
 * Why bother at all? Because the failure mode of an AI feature that is simply
 * absent when the API is down is that the tool quietly gets worse at exactly
 * the moment nobody notices. A manager at the end of the quarter with a flaky
 * connection should still be told they have pasted last month's comment.
 *
 * It is also the thing that makes the feature testable without a network: the
 * same orchestration path runs in tests with Gemini switched off.
 */

/** Lowercase, collapse whitespace, drop punctuation — for comparing meaning-free. */
export function normalise(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Jaccard similarity over word sets.
 *
 * A blunt instrument, and deliberately so: it catches copy-paste and
 * near-copy-paste, which is the version of repetition a string comparison can
 * honestly claim to find. Rephrased repetition — the same judgement in new
 * words — is the model's job, and the model is much better at it.
 */
export function wordOverlap(a: string, b: string): number {
  const setA = new Set(normalise(a).split(" ").filter(Boolean));
  const setB = new Set(normalise(b).split(" ").filter(Boolean));
  if (setA.size === 0 || setB.size === 0) return 0;

  let shared = 0;
  for (const word of setA) if (setB.has(word)) shared += 1;

  return shared / (setA.size + setB.size - shared);
}

/** Above this, two comments are the same comment for practical purposes. */
export const REPEAT_THRESHOLD = 0.8;

/**
 * Words that suggest a dimension is being talked about. Used only to notice
 * that a dimension scored at an extreme is not mentioned at all — a question
 * the employee will certainly ask.
 */
const DIMENSION_WORDS: Record<string, string[]> = {
  "Output Quality": [
    "quality",
    "output",
    "work",
    "bug",
    "bugs",
    "defect",
    "ship",
    "shipped",
    "delivery",
    "delivered",
    "accuracy",
    "accurate",
    "rework",
    "error",
    "errors",
    "code",
    "report",
    "reports",
  ],
  Attendance: [
    "attendance",
    "absent",
    "absence",
    "late",
    "lateness",
    "punctual",
    "punctuality",
    "leave",
    "sick",
    "shift",
    "shifts",
    "on time",
    "turned up",
    "available",
    "unavailable",
    "present",
  ],
  Teamwork: [
    "team",
    "teamwork",
    "colleague",
    "colleagues",
    "peer",
    "peers",
    "help",
    "helped",
    "helping",
    "support",
    "supported",
    "handover",
    "collaborat",
    "pair",
    "mentor",
    "onboard",
    "shared",
    "communication",
  ],
};

function mentionsDimension(comment: string, dimension: string): boolean {
  const text = normalise(comment);
  return (DIMENSION_WORDS[dimension] ?? []).some((word) =>
    text.includes(normalise(word)),
  );
}

/** Scores worth explaining: the bad ones and the top one. */
function isExtreme(score: number): boolean {
  return score <= 2 || score === 5;
}

export function offlineCheck(
  draft: ReviewDraft,
  history: Review[],
): ReviewCheck {
  const issues: CheckIssue[] = [];
  const questions: string[] = [];
  const comment = draft.comment.trim();

  if (comment.length < COMMENT_MIN) {
    issues.push({
      type: "vague",
      detail:
        "There is barely a comment here yet — an employee reading this would learn nothing about their month.",
    });
    questions.push(
      "What is the one thing this person did in this period that you would mention if you only had a sentence?",
    );
  }

  const repeated = history.find(
    (review) => wordOverlap(review.comment, comment) >= REPEAT_THRESHOLD,
  );
  if (repeated) {
    issues.push({
      type: "repeats_previous",
      detail: `This is almost word for word what you wrote for ${repeated.periodMonth.slice(0, 7)}.`,
    });
    questions.push("What changed since last month, if anything?");
  }

  const pairs: Array<[string, number]> = [
    ["Output Quality", draft.outputQuality],
    ["Attendance", draft.attendance],
    ["Teamwork", draft.teamwork],
  ];

  const unexplained = pairs.filter(
    ([label, score]) => isExtreme(score) && !mentionsDimension(comment, label),
  );

  if (unexplained.length > 0 && comment.length >= COMMENT_MIN) {
    const names = unexplained.map(([label]) => label).join(" and ");
    issues.push({
      type: "missing_dimension",
      detail: `You scored ${names} at an extreme, but the comment does not mention ${unexplained.length > 1 ? "them" : "it"}.`,
    });
    questions.push(`What happened with ${names} this period?`);
  }

  return {
    verdict: issues.length > 0 ? "needs_work" : "ready",
    issues: issues.slice(0, 3),
    strengths: [],
    questions: questions.slice(0, 3),
    source: "local",
  };
}
