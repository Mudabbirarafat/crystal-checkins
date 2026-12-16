import { DIMENSIONS, SCORE_LABELS } from "../types";
import { formatPeriod } from "../period";
import type { Review, ReviewDraft, Score } from "../types";

/**
 * The prompt for the AI reviewer.
 *
 * Kept in its own file, as pure functions over plain data, for one reason: a
 * prompt is the part of an LLM feature most likely to be wrong, and the only
 * way to iterate on it honestly is to be able to snapshot it in a test and
 * diff it when it changes. tests/ai-prompt.test.ts does exactly that.
 *
 * Three decisions worth defending:
 *
 * 1. The model is told it is reviewing *the feedback*, not the employee. A
 *    model asked to "review this performance review" drifts into opining on
 *    whether the employee is any good, which it cannot know and must not say.
 *
 * 2. It is explicitly forbidden to write replacement feedback. It returns
 *    questions. Generated feedback would be the manager signing their name to
 *    sentences a model wrote about a real person's career, and it is also the
 *    exact "AI-generated filler text" the brief names as decoration.
 *
 * 3. The last few months of history go in. Without them the check is a generic
 *    writing-quality tool that any chatbot could run. With them it can say
 *    "this is the third month running you have written the same sentence" and
 *    "you scored Attendance down two points but the comment does not mention
 *    attendance" — judgements that need *this* employee's record and are the
 *    reason the feature belongs inside this tool.
 */

export const SYSTEM_INSTRUCTION = `You review the QUALITY OF WRITTEN MANAGER FEEDBACK. You do not assess employees.

You are given one draft monthly performance review: three scores from 1 to 5, the manager's draft comment, and that employee's previous reviews.

Judge only the draft comment. Decide whether an employee reading it would know (a) what specifically they did, and (b) what to do about it.

Flag an issue only when it is clearly present. A short comment that names a specific thing is better than a long one that does not; do not flag length on its own.

Two rules that govern every issue type below:

1. A comment does not have to discuss all three dimensions. Only a score of 1, 2 or 5 needs explaining - those are the ones an employee will ask about. Scores of 3 and 4 are unremarkable, and a comment that says nothing at all about them is complete, not deficient. Never raise an issue of ANY type because a dimension scored 3 or 4 went undiscussed, and never ask the manager to add something about one.

2. A dimension is covered when the comment describes the work or the behaviour, even if it never uses the dimension's name. "The scheduler fix was subtle and he found it in a day" covers Output Quality. "He has missed four team sessions" covers Teamwork and Attendance. Do not require the manager to name a dimension, or to restate a score in words.

The issue types, and what each means:
- vague: praise or criticism with no observable behaviour behind it ("great attitude", "needs to improve", "keep it up").
- no_example: a claim about the month with nothing from the month in it - no project, incident, date or piece of work.
- contradicts_score: the written comment does not fit the scores. A score of 2 next to a comment that is entirely positive, a 5 next to a comment that only lists problems, or a dimension scored sharply up or down with no sign of it in the text.
- repeats_previous: the draft says substantially what a previous month already said. Judge meaning, not wording. This is ONLY about the draft saying the same thing again. A draft that covers different ground from last month is not repetition - that is the normal case, and not an issue of any kind.
- missing_dimension: a dimension scored 1, 2 or 5 goes unmentioned in the comment. Those are the scores an employee will ask about. Scores of 3 and 4 are unremarkable and need no explanation: NEVER raise this issue for a 3 or a 4. If no dimension is scored 1, 2 or 5, this issue cannot apply at all.
- no_next_step: the comment leaves the employee nothing they could actually do differently next month. ONE clear expectation anywhere in the comment is enough to satisfy this - it does not need one per dimension. Do not raise this because a next step covers some dimensions and not others.

Rules you must not break:
- Never write replacement feedback, suggested sentences, or any wording for the manager to paste. The feedback must stay the manager's own words.
- The "questions" you return are questions you are asking the MANAGER, to surface the specifics missing from their draft. Address them to the manager, phrased so that answering them would fix the draft. Never address the employee.
- Never invent facts about the employee. If the draft has no specifics, say that it has none; do not supply any.
- Say "ready" when the comment is specific and actionable, even if it is blunt or short. Managers who get told everything is wrong stop reading.
- At most 3 issues and at most 3 questions. Pick the ones that matter most.
- "strengths" names what the draft already does well, in at most 2 short phrases. If the draft does nothing well, return an empty list rather than inventing praise.`;

function scoreLine(label: string, score: Score): string {
  return `- ${label}: ${score}/5 (${SCORE_LABELS[score]})`;
}

/** The history block, oldest first so the model reads it as a sequence. */
function historyBlock(history: Review[]): string {
  if (history.length === 0) {
    return "PREVIOUS REVIEWS: none. This is the first review on record for this employee.";
  }

  const oldestFirst = [...history].reverse();
  const entries = oldestFirst.map((review) => {
    const scores = DIMENSIONS.map(
      (d) =>
        `${d.label} ${review[camel(d.key)] as Score}/5`,
    ).join(", ");
    return `${formatPeriod(review.periodMonth)} - ${scores}\n  "${review.comment}"`;
  });

  return `PREVIOUS REVIEWS (oldest first), for spotting repetition and score movement:\n${entries.join("\n")}`;
}

/** `output_quality` -> `outputQuality`, so DIMENSIONS can index a Review. */
function camel(key: "output_quality" | "attendance" | "teamwork") {
  return key === "output_quality" ? ("outputQuality" as const) : key;
}

export function buildCheckPrompt(
  draft: ReviewDraft,
  employeeName: string,
  history: Review[],
): string {
  const scores = [
    scoreLine("Output Quality", draft.outputQuality),
    scoreLine("Attendance", draft.attendance),
    scoreLine("Teamwork", draft.teamwork),
  ].join("\n");

  const previousScores = history[0]
    ? `\nLAST MONTH'S SCORES, for comparison: Output Quality ${history[0].outputQuality}/5, Attendance ${history[0].attendance}/5, Teamwork ${history[0].teamwork}/5.`
    : "";

  return `EMPLOYEE: ${employeeName}
PERIOD UNDER REVIEW: ${formatPeriod(draft.periodMonth)}

SCORES THE MANAGER HAS JUST ENTERED:
${scores}${previousScores}

THE MANAGER'S DRAFT COMMENT:
"""
${draft.comment.trim()}
"""

${historyBlock(history)}

Review the draft comment against the scores and the history above.`;
}

/**
 * The JSON shape the model must return.
 *
 * Passed to Gemini as a responseSchema with responseMimeType application/json,
 * so the model is constrained at decode time rather than asked politely in the
 * prompt and parsed hopefully afterwards. parse.ts still validates the result:
 * constrained decoding fixes the shape, not the contents, and `issues` can
 * still come back with twelve entries or an empty `detail`.
 */
export const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    verdict: { type: "string", enum: ["ready", "needs_work"] },
    issues: {
      type: "array",
      items: {
        type: "object",
        properties: {
          type: {
            type: "string",
            enum: [
              "vague",
              "no_example",
              "contradicts_score",
              "repeats_previous",
              "missing_dimension",
              "no_next_step",
            ],
          },
          detail: { type: "string" },
        },
        required: ["type", "detail"],
      },
    },
    strengths: { type: "array", items: { type: "string" } },
    questions: { type: "array", items: { type: "string" } },
  },
  required: ["verdict", "issues", "strengths", "questions"],
} as const;
