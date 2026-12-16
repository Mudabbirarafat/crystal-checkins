import type { Review, ReviewDraft, Score } from "@/lib/types";

const EMPLOYEE = "22222222-2222-4222-8222-000000000003";
const REVIEWER = "11111111-1111-4111-8111-000000000001";

export function draft(overrides: Partial<ReviewDraft> = {}): ReviewDraft {
  return {
    employeeId: EMPLOYEE,
    periodMonth: "2026-11-01",
    outputQuality: 4,
    attendance: 4,
    teamwork: 4,
    comment:
      "Shipped the ingestion rewrite on time and the tests caught two regressions before release.",
    ...overrides,
  };
}

export function review(overrides: Partial<Review> = {}): Review {
  const period = overrides.periodMonth ?? "2026-10-01";
  return {
    id: `review-${period}`,
    employeeId: EMPLOYEE,
    reviewerId: REVIEWER,
    periodMonth: period,
    outputQuality: 4 as Score,
    attendance: 4 as Score,
    teamwork: 4 as Score,
    comment: "A perfectly ordinary month with nothing much to report.",
    aiCheck: null,
    createdAt: "2026-11-03T09:20:00Z",
    ...overrides,
  };
}
