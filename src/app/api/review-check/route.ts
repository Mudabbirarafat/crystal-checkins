import { NextResponse } from "next/server";
import { canReview, findPerson } from "@/lib/directory";
import { requirePerson, NotSignedIn } from "@/lib/session";
import { recentReviewsForEmployee } from "@/lib/reviews";
import { checkReview, HISTORY_WINDOW } from "@/lib/ai/check";
import { checkRequestSchema, firstError } from "@/lib/validation";

/**
 * POST /api/review-check — run the AI reviewer over a draft.
 *
 * Called from the review form before submit, never automatically on every
 * keystroke: the manager presses "Check this review". Debounced background
 * calls would burn free-tier quota on half-typed sentences and, worse, would
 * interrupt someone mid-thought with criticism of a sentence they had not
 * finished writing.
 *
 * This endpoint writes nothing. The verdict is only persisted when the review
 * itself is submitted (see /api/reviews), so a manager can check a draft as
 * often as they like without leaving a trail of abandoned opinions.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let reviewer;
  try {
    reviewer = await requirePerson();
  } catch (error) {
    if (error instanceof NotSignedIn) {
      return NextResponse.json({ error: "Not signed in" }, { status: 401 });
    }
    throw error;
  }

  if (!reviewer.isManager) {
    return NextResponse.json(
      { error: "Only managers write reviews" },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Expected a JSON body" }, { status: 400 });
  }

  const parsed = checkRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: firstError(parsed.error) }, { status: 400 });
  }

  const draft = parsed.data;

  // The employee id arrives in a request body, so it is checked here and not
  // only in the dropdown that produced it.
  if (!canReview(reviewer.id, draft.employeeId)) {
    return NextResponse.json(
      { error: "That person does not report to you" },
      { status: 403 },
    );
  }

  const employee = findPerson(draft.employeeId)!;

  // Fetch one extra month and drop the one being rewritten: re-checking an
  // existing November must not compare November against itself and announce
  // that the manager is repeating themselves.
  const history = (
    await recentReviewsForEmployee(draft.employeeId, HISTORY_WINDOW + 1)
  ).filter((review) => review.periodMonth !== draft.periodMonth);

  const check = await checkReview(draft, employee.name, history, {
    onError: (error) => {
      // Server-side log only. The manager is told the check ran in reduced
      // mode; they are not shown a stack trace from a third-party API.
      console.error("[review-check] falling back to the offline guard:", error);
    },
    onDrop: (dropped) => {
      // Not an error — the check ran and one claim did not survive the fact
      // check. Logged because a rising rate here is how a prompt regression
      // would first show up.
      console.warn(
        `[review-check] dropped a ${dropped.type} claim: ${dropped.reason}`,
      );
    },
  });

  return NextResponse.json({ check });
}
