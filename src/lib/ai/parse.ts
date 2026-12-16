import { z } from "zod";
import type { CheckIssue, ReviewCheck } from "../types";

/**
 * Validating what the model sent back.
 *
 * Gemini is asked for JSON with a response schema, so in the normal case this
 * is a formality. It is here because "the model usually returns valid JSON" is
 * not a thing to build a submit button on: the model can return an empty
 * candidate when it hits a safety filter or a token limit, wrap the JSON in a
 * ```json fence despite being told not to, or return twelve issues when the
 * prompt asked for three.
 *
 * The rule throughout: anything malformed is dropped, not repaired with a
 * guess. A check that silently invents an issue is worse than one that shows
 * fewer.
 */

const MAX_ISSUES = 3;
const MAX_QUESTIONS = 3;
const MAX_STRENGTHS = 2;

const issueSchema = z.object({
  type: z.enum([
    "vague",
    "no_example",
    "contradicts_score",
    "repeats_previous",
    "missing_dimension",
    "no_next_step",
  ]),
  detail: z.string().trim().min(1).max(400),
});

const rawCheckSchema = z.object({
  verdict: z.enum(["ready", "needs_work"]),
  issues: z.array(z.unknown()).default([]),
  strengths: z.array(z.unknown()).default([]),
  questions: z.array(z.unknown()).default([]),
});

/** Keep the strings, drop anything that is not one. */
function cleanStrings(values: unknown[], limit: number): string[] {
  return values
    .filter((v): v is string => typeof v === "string")
    .map((v) => v.trim())
    .filter((v) => v.length > 0 && v.length <= 400)
    .slice(0, limit);
}

/** Drop malformed issues; keep at most one of each type. */
function cleanIssues(values: unknown[]): CheckIssue[] {
  const seen = new Set<string>();
  const out: CheckIssue[] = [];

  for (const value of values) {
    const parsed = issueSchema.safeParse(value);
    if (!parsed.success) continue;
    if (seen.has(parsed.data.type)) continue;
    seen.add(parsed.data.type);
    out.push(parsed.data);
    if (out.length === MAX_ISSUES) break;
  }

  return out;
}

/**
 * Strip a ```json fence if the model added one.
 *
 * Should not happen with responseMimeType set, but it is three lines and it
 * turns a hard failure into a success.
 */
export function stripCodeFence(text: string): string {
  const trimmed = text.trim();
  if (!trimmed.startsWith("```")) return trimmed;
  return trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
}

export class UnusableModelOutput extends Error {
  constructor(reason: string) {
    super(`The AI reviewer returned something unusable: ${reason}`);
    this.name = "UnusableModelOutput";
  }
}

/** Parse and normalise raw model text into a ReviewCheck. Throws if it cannot. */
export function parseCheck(text: string): ReviewCheck {
  let json: unknown;
  try {
    json = JSON.parse(stripCodeFence(text));
  } catch {
    throw new UnusableModelOutput("not JSON");
  }

  const parsed = rawCheckSchema.safeParse(json);
  if (!parsed.success) {
    throw new UnusableModelOutput("missing a required field");
  }

  const issues = cleanIssues(parsed.data.issues);

  return {
    // The model is not trusted to keep `verdict` and `issues` consistent with
    // each other. If it flagged something, the verdict is needs_work; if it
    // flagged nothing, there is nothing to act on, so it is ready. The verdict
    // is derived from the evidence rather than stated separately, which also
    // means the badge in the UI can never disagree with the list under it.
    verdict: issues.length > 0 ? "needs_work" : "ready",
    issues,
    strengths: cleanStrings(parsed.data.strengths, MAX_STRENGTHS),
    questions: cleanStrings(parsed.data.questions, MAX_QUESTIONS),
    source: "gemini",
  };
}
