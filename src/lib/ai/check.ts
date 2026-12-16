import { COMMENT_MIN } from "../validation";
import { buildCheckPrompt } from "./prompt";
import { callGemini, geminiConfigured, GeminiUnavailable } from "./gemini";
import { offlineCheck } from "./offline";
import { parseCheck, UnusableModelOutput } from "./parse";
import type { Review, ReviewCheck, ReviewDraft } from "../types";

/**
 * Orchestration: deterministic guard, then the model, then a merge.
 *
 * The order matters and each branch is deliberate.
 */

/** How many previous months the model gets to see. */
export const HISTORY_WINDOW = 4;

export interface CheckDeps {
  /** Injected so tests can run the whole path without a network. */
  callModel?: (prompt: string) => Promise<string>;
  modelAvailable?: () => boolean;
  onError?: (error: unknown) => void;
}

export async function checkReview(
  draft: ReviewDraft,
  employeeName: string,
  history: Review[],
  deps: CheckDeps = {},
): Promise<ReviewCheck> {
  const callModel = deps.callModel ?? callGemini;
  const modelAvailable = deps.modelAvailable ?? geminiConfigured;

  const local = offlineCheck(draft, history);

  // An empty or near-empty comment does not need a language model to diagnose,
  // and spending a request on one burns free-tier quota that a real draft will
  // want later. The offline guard already says the only useful thing there is
  // to say.
  if (draft.comment.trim().length < COMMENT_MIN) return local;

  if (!modelAvailable()) return local;

  try {
    const prompt = buildCheckPrompt(
      draft,
      employeeName,
      history.slice(0, HISTORY_WINDOW),
    );
    const parsed = parseCheck(await callModel(prompt));
    return mergeChecks(parsed, local);
  } catch (error) {
    // Degrade, never block. A manager cannot be stopped from writing a review
    // because a third-party API is having an afternoon.
    if (
      deps.onError &&
      (error instanceof GeminiUnavailable || error instanceof UnusableModelOutput)
    ) {
      deps.onError(error);
    } else if (deps.onError) {
      deps.onError(error);
    }
    return local;
  }
}

/**
 * Fold the deterministic findings into the model's answer.
 *
 * Only one direction: a near-verbatim repeat that the offline guard measured
 * is evidence, not opinion, so if the model missed it the finding still
 * stands. Nothing else is merged — the model's reading of vagueness and
 * actionability is better than a keyword list's, and stacking both would
 * produce two different sentences about the same defect.
 */
export function mergeChecks(
  model: ReviewCheck,
  local: ReviewCheck,
): ReviewCheck {
  const localRepeat = local.issues.find((i) => i.type === "repeats_previous");
  const modelSawIt = model.issues.some((i) => i.type === "repeats_previous");

  if (!localRepeat || modelSawIt) return model;

  const issues = [localRepeat, ...model.issues].slice(0, 3);
  return {
    ...model,
    issues,
    verdict: "needs_work",
  };
}
