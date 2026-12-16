import { describe, expect, it } from "vitest";
import { checkReview } from "@/lib/ai/check";
import type { Review, ReviewDraft } from "@/lib/types";

/**
 * Live tests. Real Gemini calls, real money (well — real free-tier quota).
 *
 *   npm run ai:smoke
 *
 * Excluded from `npm test` by living under tests/live/ and having their own
 * config. Run them before a deploy, and after changing the prompt.
 *
 * These assert on *behaviour*, not on exact wording, because the wording is
 * the model's and will differ between runs. What is asserted is the thing the
 * feature promises: a vague comment is flagged, a specific one is not, and a
 * pasted comment is spotted as a repeat.
 *
 * If one of these fails it is a real signal — either the model has drifted or
 * the prompt change made things worse. That is the point of having them.
 */

const configured = Boolean(process.env.GOOGLE_API_KEY);

const BASE: ReviewDraft = {
  employeeId: "22222222-2222-4222-8222-000000000003",
  periodMonth: "2026-11-01",
  outputQuality: 5,
  attendance: 4,
  teamwork: 2,
  comment: "",
};

const LAST_MONTH: Review = {
  id: "h1",
  employeeId: BASE.employeeId,
  reviewerId: "11111111-1111-4111-8111-000000000001",
  periodMonth: "2026-10-01",
  outputQuality: 5,
  attendance: 4,
  teamwork: 3,
  comment:
    "Shipped everything he committed to. Did not attend the team retro again and left the on-call handover to Deepa without agreeing it first. The work is not the issue here.",
  aiCheck: null,
  createdAt: "2026-11-03T09:20:00Z",
};

describe.skipIf(!configured)("Gemini, for real", () => {
  it("reaches the model and comes back with a usable verdict", async () => {
    const check = await checkReview(
      { ...BASE, comment: "Good month overall. Keep it up." },
      "Chen Wei",
      [LAST_MONTH],
      {
        onError: (error) => {
          throw error;
        },
      },
    );

    // source === "local" here would mean the call failed and the offline guard
    // answered instead — exactly the silent degradation this test exists to
    // catch before it reaches production.
    expect(check.source).toBe("gemini");
  });

  it("flags a vague comment that does not explain a teamwork score of 2", async () => {
    const check = await checkReview(
      { ...BASE, comment: "Good month overall. Keep it up." },
      "Chen Wei",
      [LAST_MONTH],
    );

    expect(check.verdict).toBe("needs_work");
    expect(check.issues.length).toBeGreaterThan(0);
    expect(check.questions.length).toBeGreaterThan(0);
  });

  it("passes a comment that names specifics and gives a next step", async () => {
    const check = await checkReview(
      {
        ...BASE,
        comment:
          "Technically his best month of the half — the scheduler fix was subtle and he found it in a day. But he has now missed four consecutive team sessions, and Jasleen has stopped routing work through him because she cannot get a reply. I want him at the next two retros, and review requests answered inside a working day.",
      },
      "Chen Wei",
      [LAST_MONTH],
    );

    expect(check.source).toBe("gemini");
    expect(check.verdict).toBe("ready");
  });

  it("spots last month's comment pasted into this month", async () => {
    const check = await checkReview(
      { ...BASE, teamwork: 3, comment: LAST_MONTH.comment },
      "Chen Wei",
      [LAST_MONTH],
    );

    expect(check.issues.map((issue) => issue.type)).toContain(
      "repeats_previous",
    );
  });

  it("never returns feedback for the manager to paste", async () => {
    // The system instruction forbids it. This is the check that it holds.
    const check = await checkReview(
      { ...BASE, comment: "Needs to improve. Not where I want him to be." },
      "Chen Wei",
      [LAST_MONTH],
    );

    for (const question of check.questions) {
      expect(question).toMatch(/\?\s*$/);
    }
  });
});

describe.skipIf(configured)("Gemini, for real", () => {
  it("is skipped without GOOGLE_API_KEY", () => {
    expect(configured).toBe(false);
  });
});
