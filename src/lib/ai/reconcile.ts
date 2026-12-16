import { wordOverlap } from "./offline";
import type { CheckIssue, Review, ReviewCheck, ReviewDraft } from "../types";

/**
 * Checking the model's claims against facts the app already holds.
 *
 * `responseSchema` constrains the *shape* of what comes back. Nothing
 * constrains the *contents*, and in testing this is where the feature was
 * actually weakest — not malformed JSON, but confident, well-formed claims
 * that were simply untrue:
 *
 *   "The comment does not address Attendance or Teamwork, both of which are
 *    scored as 4/5."                                     [missing_dimension]
 *
 * — raised against a draft where nothing was scored at an extreme, which is
 * the only case that issue type is defined for. And:
 *
 *   "The previous review highlighted issues with Teamwork, but the current
 *    feedback ignores these."                             [repeats_previous]
 *
 * — which is not repetition at all; the label was simply misapplied.
 *
 * Both claims are decidable here. The scores are in the draft and the previous
 * comments are in the history, so an issue that contradicts them can be
 * dropped rather than shown. That matters more than it sounds: a reviewer that
 * flags a genuinely good comment is worse than no reviewer, because the third
 * time it happens the manager stops reading the panel.
 *
 * This only ever *removes* issues. It never invents one and never rewrites the
 * model's wording — if the claim survives the fact check, it is shown exactly
 * as the model made it.
 */

/** Scores an employee will ask about, and so the ones a comment should cover. */
function extremes(draft: ReviewDraft): boolean {
  const scores = [draft.outputQuality, draft.attendance, draft.teamwork];
  return scores.some((score) => score <= 2 || score === 5);
}

/**
 * The floor below which a claim of repetition is not supportable.
 *
 * Deliberately far below the offline guard's own threshold (0.8). Between the
 * two sits the band the model is genuinely better at — the same judgement
 * rewritten in new words, which no string comparison catches. Below 0.35 the
 * two comments share almost nothing, and "you are repeating yourself" is not a
 * claim any reading of them supports.
 */
export const REPEAT_FLOOR = 0.35;

function plausiblyRepeats(draft: ReviewDraft, history: Review[]): boolean {
  return history.some(
    (review) => wordOverlap(review.comment, draft.comment) >= REPEAT_FLOOR,
  );
}

export interface Dropped {
  type: CheckIssue["type"];
  reason: string;
}

export function reconcile(
  check: ReviewCheck,
  draft: ReviewDraft,
  history: Review[],
  onDrop?: (dropped: Dropped) => void,
): ReviewCheck {
  const kept = check.issues.filter((issue) => {
    if (issue.type === "missing_dimension" && !extremes(draft)) {
      onDrop?.({
        type: issue.type,
        reason:
          "no dimension was scored at an extreme, so there is nothing this issue type can be about",
      });
      return false;
    }

    if (issue.type === "repeats_previous" && !plausiblyRepeats(draft, history)) {
      onDrop?.({
        type: issue.type,
        reason: `no previous comment overlaps the draft by ${REPEAT_FLOOR} or more`,
      });
      return false;
    }

    return true;
  });

  if (kept.length === check.issues.length) return check;

  return {
    ...check,
    issues: kept,
    // Same rule as everywhere else: the verdict follows the surviving
    // evidence, so the badge can never disagree with the list beneath it.
    verdict: kept.length > 0 ? "needs_work" : "ready",
  };
}
