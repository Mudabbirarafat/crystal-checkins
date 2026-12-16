import { NextResponse } from "next/server";
import { canReview } from "@/lib/directory";
import { requirePerson, NotSignedIn } from "@/lib/session";
import { saveReview } from "@/lib/reviews";
import { firstError, reviewDraftSchema } from "@/lib/validation";
import { storedCheckSchema } from "@/lib/ai/stored";

/**
 * POST /api/reviews — submit a monthly review.
 *
 * Two decisions worth defending.
 *
 * First, this path does not re-run the AI check and does not care what the
 * check said. A manager who has read the issues and decided to submit anyway
 * is making a judgement the tool is not entitled to overrule — they were in
 * the room and the model was not. Blocking submit would also be
 * counterproductive: the reliable way to get past a quality gate is to write
 * padding, which is the behaviour this whole feature exists to reduce.
 *
 * Second, the `ai_check` column stores the verdict the manager was actually
 * shown, sent back by the client, rather than a fresh verdict generated here.
 * The column's job is audit — "what did the tool tell them, and did they
 * submit anyway?" — and a second opinion computed after the fact answers a
 * different question, at the cost of a second model call on every submit.
 * The payload is validated against the same schema the model output goes
 * through, so the worst a hand-rolled request can do is store a well-formed
 * verdict that nobody saw; it cannot write arbitrary JSON into the row.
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

  const parsed = reviewDraftSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: firstError(parsed.error) }, { status: 400 });
  }

  const draft = parsed.data;

  // The employee id arrives in a request body, so authorisation is checked
  // here and not only in the dropdown that produced it.
  if (!canReview(reviewer.id, draft.employeeId)) {
    return NextResponse.json(
      { error: "That person does not report to you" },
      { status: 403 },
    );
  }

  // A missing or malformed check is not an error — the manager may have
  // submitted without asking for one, or the check may have failed. The row
  // then records that no verdict was shown, which is itself the truth.
  const check = storedCheckSchema.safeParse(
    (body as { check?: unknown }).check,
  );

  const saved = await saveReview(
    draft,
    reviewer.id,
    check.success ? check.data : null,
  );

  return NextResponse.json({ ok: true, review: saved });
}
