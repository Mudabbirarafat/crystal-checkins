import { COMMENT_MIN } from "../validation";
import { buildCheckPrompt } from "./prompt";
import { callGemini, geminiConfigured } from "./gemini";
import { offlineCheck } from "./offline";
import { parseCheck } from "./parse";
import { reconcile, type Dropped } from "./reconcile";
import type { Review, ReviewCheck, ReviewDraft } from "../types";

/**
 * Orchestration.
 *
 * Four passes, each with one job:
 *
 *   offlineCheck  what can be decided without a model at all
 *   parseCheck    is the model's answer the right shape?
 *   reconcile     are its claims true, given the scores and the history?
 *   mergeChecks   did it miss something the offline guard measured?
 *
 * The order matters and each branch is deliberate.
 */

/** How many previous months the model gets to see. */
export const HISTORY_WINDOW = 4;

export interface CheckDeps {
  /** Injected so tests can run the whole path without a network. */
  callModel?: (prompt: string) => Promise<string>;
  modelAvailable?: () => boolean;
  /** The check could not run; the offline guard answered instead. */
  onError?: (error: unknown) => void;
  /**
   * The check ran, but one of its claims contradicted the data and was
   * dropped. Not an error — worth logging separately, because a rising rate
   * here is how you would notice a prompt regression.
   */
  onDrop?: (dropped: Dropped) => void;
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

    const checked = reconcile(parsed, draft, history, deps.onDrop);

    return mergeChecks(checked, local);
  } catch (error) {
    // Degrade, never block. A manager cannot be stopped from writing a review
    // because a third-party API is having an afternoon. GeminiUnavailable and
    // UnusableModelOutput are the expected failures; anything else is a bug
    // here rather than out there, but it reaches the same fallback because the
    // manager's needs are identical either way.
    deps.onError?.(error);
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
