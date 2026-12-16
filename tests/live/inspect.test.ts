import { describe, expect, it } from "vitest";
import { checkReview } from "@/lib/ai/check";
import type { Review, ReviewDraft } from "@/lib/types";

/**
 * Not an assertion suite — a window.
 *
 * Prints what the model actually said for a handful of drafts, so a prompt
 * change can be judged on its output rather than on a pass/fail. Run with
 * `npm run ai:smoke` alongside the real live tests.
 */

const configured = Boolean(process.env.GOOGLE_API_KEY);

const HISTORY: Review[] = [
  {
    id: "h1",
    employeeId: "22222222-2222-4222-8222-000000000003",
    reviewerId: "11111111-1111-4111-8111-000000000001",
    periodMonth: "2026-10-01",
    outputQuality: 5,
    attendance: 4,
    teamwork: 3,
    comment:
      "Shipped everything he committed to. Did not attend the team retro again and left the on-call handover to Deepa without agreeing it first. The work is not the issue here.",
    aiCheck: null,
    createdAt: "2026-11-03T09:20:00Z",
  },
];

const CASES: Array<{ name: string; want: string; draft: ReviewDraft }> = [
  {
    name: "specific, names a next step",
    want: "ready",
    draft: {
      employeeId: HISTORY[0].employeeId,
      periodMonth: "2026-11-01",
      outputQuality: 5,
      attendance: 4,
      teamwork: 2,
      comment:
        "Technically his best month of the half — the scheduler fix was subtle and he found it in a day. But he has now missed four consecutive team sessions, and Jasleen has stopped routing work through him because she cannot get a reply. I want him at the next two retros, and review requests answered inside a working day.",
    },
  },
  {
    name: "short but specific",
    want: "ready",
    draft: {
      employeeId: HISTORY[0].employeeId,
      periodMonth: "2026-11-01",
      outputQuality: 4,
      attendance: 4,
      teamwork: 4,
      comment:
        "Cleared the September invoicing backlog from 340 open items to under 20. Next month I want the matching rules written down so Kavya can run it too.",
    },
  },
  {
    name: "vague",
    want: "needs_work",
    draft: {
      employeeId: HISTORY[0].employeeId,
      periodMonth: "2026-11-01",
      outputQuality: 5,
      attendance: 4,
      teamwork: 2,
      comment: "Good month overall. Keep it up.",
    },
  },
];

describe.skipIf(!configured)("what the model says", () => {
  for (const testCase of CASES) {
    it(testCase.name, async () => {
      const check = await checkReview(testCase.draft, "Chen Wei", HISTORY);
      console.log(
        `\n--- ${testCase.name} (want ${testCase.want}, got ${check.verdict}, via ${check.source})`,
      );
      for (const issue of check.issues) {
        console.log(`    [${issue.type}] ${issue.detail}`);
      }
      for (const strength of check.strengths) console.log(`    + ${strength}`);
      for (const question of check.questions) console.log(`    ? ${question}`);
      expect(check.source).toBe("gemini");
    });
  }
});
