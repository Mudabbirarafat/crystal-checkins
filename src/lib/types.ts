/**
 * Shared domain types.
 *
 * The three scored dimensions are fixed by the brief (Output Quality,
 * Attendance, Teamwork). They are modelled as a const tuple rather than three
 * loose fields so that the form, the validator, the chart and the AI prompt
 * all iterate the same list — adding a fourth dimension later is one edit
 * here plus one database column, not a hunt through the UI.
 */
export const DIMENSIONS = [
  {
    key: "output_quality",
    label: "Output Quality",
    hint: "Correctness, craft and reliability of the work shipped this month.",
  },
  {
    key: "attendance",
    label: "Attendance",
    hint: "Presence, punctuality and being reachable when the team needed them.",
  },
  {
    key: "teamwork",
    label: "Teamwork",
    hint: "Collaboration, handovers, and how they left colleagues better off.",
  },
] as const;

export type DimensionKey = (typeof DIMENSIONS)[number]["key"];

/** Scores are 1–5 inclusive, integers only. */
export type Score = 1 | 2 | 3 | 4 | 5;

export const SCORE_LABELS: Record<Score, string> = {
  1: "Well below expectation",
  2: "Below expectation",
  3: "Meets expectation",
  4: "Above expectation",
  5: "Outstanding",
};

/** A person in the hardcoded directory. */
export interface Person {
  id: string;
  name: string;
  title: string;
  /** Manager's id, or null for the managers themselves. */
  managerId: string | null;
  isManager: boolean;
}

/** One monthly review — exactly one row in `reviews`. */
export interface Review {
  id: string;
  employeeId: string;
  reviewerId: string;
  /** First day of the month under review, as `YYYY-MM-01`. */
  periodMonth: string;
  outputQuality: Score;
  attendance: Score;
  teamwork: Score;
  comment: string;
  /** Whatever the AI reviewer said about this comment, kept for audit. */
  aiCheck: ReviewCheck | null;
  createdAt: string;
}

/** A review as the form produces it, before it has an id or a timestamp. */
export interface ReviewDraft {
  employeeId: string;
  periodMonth: string;
  outputQuality: Score;
  attendance: Score;
  teamwork: Score;
  comment: string;
}

/**
 * The AI reviewer's verdict on a single draft comment.
 *
 * `ready` means the comment is specific enough to act on. `needs_work` means
 * it is not — but the manager can still submit. See docs/AI_NOTE.md for why
 * this is advisory and not a gate.
 */
export type CheckVerdict = "ready" | "needs_work";

export type IssueType =
  | "vague"
  | "no_example"
  | "contradicts_score"
  | "repeats_previous"
  | "missing_dimension"
  | "no_next_step";

export interface CheckIssue {
  type: IssueType;
  /** One sentence naming the specific defect, quoting the comment if useful. */
  detail: string;
}

export interface ReviewCheck {
  verdict: CheckVerdict;
  issues: CheckIssue[];
  /** What is already good. Present so the check is not purely negative. */
  strengths: string[];
  /**
   * Questions for the manager to answer, not sentences to paste. The written
   * feedback stays the manager's own words; the AI only asks what is missing.
   */
  questions: string[];
  /** "gemini" when the model answered, "local" when only the offline guard ran. */
  source: "gemini" | "local";
}

export const ISSUE_LABELS: Record<IssueType, string> = {
  vague: "Too general to act on",
  no_example: "No concrete example",
  contradicts_score: "Does not match the scores",
  repeats_previous: "Repeats last month's feedback",
  missing_dimension: "A scored dimension goes unmentioned",
  no_next_step: "Nothing to do next",
};
