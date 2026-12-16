import "server-only";
import { supabase } from "./supabase";
import { byPeriodDesc } from "./period";
import type { Review, ReviewCheck, ReviewDraft, Score } from "./types";

/**
 * Every query against the `reviews` table lives here.
 *
 * Route handlers and server components call these functions; nothing else
 * imports the Supabase client. That keeps the column names in one file, so
 * the snake_case of the database never leaks into the React tree.
 */

/** The shape Supabase returns. snake_case, straight from Postgres. */
interface ReviewRow {
  id: string;
  employee_id: string;
  reviewer_id: string;
  period_month: string;
  output_quality: number;
  attendance: number;
  teamwork: number;
  comment: string;
  ai_check: ReviewCheck | null;
  created_at: string;
}

const COLUMNS =
  "id, employee_id, reviewer_id, period_month, output_quality, attendance, teamwork, comment, ai_check, created_at";

function toReview(row: ReviewRow): Review {
  return {
    id: row.id,
    employeeId: row.employee_id,
    reviewerId: row.reviewer_id,
    // Postgres `date` comes back as `YYYY-MM-DD`; the app's period convention
    // is the first of the month, which the check constraint guarantees.
    periodMonth: row.period_month,
    outputQuality: row.output_quality as Score,
    attendance: row.attendance as Score,
    teamwork: row.teamwork as Score,
    comment: row.comment,
    aiCheck: row.ai_check,
    createdAt: row.created_at,
  };
}

/** Every review for one employee, newest month first. */
export async function reviewsForEmployee(employeeId: string): Promise<Review[]> {
  const { data, error } = await supabase()
    .from("reviews")
    .select(COLUMNS)
    .eq("employee_id", employeeId)
    .order("period_month", { ascending: false });

  if (error) throw new Error(`Could not load reviews: ${error.message}`);
  return (data as ReviewRow[]).map(toReview);
}

/**
 * The `limit` most recent reviews for an employee, newest first.
 *
 * This is what the AI reviewer reads as context. It is capped because the
 * prompt has to stay small and because feedback from a year ago is not what
 * "are you repeating yourself?" means.
 */
export async function recentReviewsForEmployee(
  employeeId: string,
  limit: number,
): Promise<Review[]> {
  const { data, error } = await supabase()
    .from("reviews")
    .select(COLUMNS)
    .eq("employee_id", employeeId)
    .order("period_month", { ascending: false })
    .limit(limit);

  if (error) throw new Error(`Could not load review history: ${error.message}`);
  return (data as ReviewRow[]).map(toReview);
}

/**
 * Every review written for a given month, for a whole set of employees.
 *
 * One query for the manager's ten reports rather than ten queries, because
 * the dashboard needs to mark each report as done or outstanding.
 */
export async function reviewsForPeriod(
  employeeIds: string[],
  periodMonth: string,
): Promise<Map<string, Review>> {
  if (employeeIds.length === 0) return new Map();

  const { data, error } = await supabase()
    .from("reviews")
    .select(COLUMNS)
    .in("employee_id", employeeIds)
    .eq("period_month", periodMonth);

  if (error) throw new Error(`Could not load this month: ${error.message}`);
  return new Map(
    (data as ReviewRow[]).map((row) => [row.employee_id, toReview(row)]),
  );
}

/** Every review written for a set of employees, newest first, grouped by person. */
export async function reviewsByEmployee(
  employeeIds: string[],
): Promise<Map<string, Review[]>> {
  if (employeeIds.length === 0) return new Map();

  const { data, error } = await supabase()
    .from("reviews")
    .select(COLUMNS)
    .in("employee_id", employeeIds)
    .order("period_month", { ascending: false });

  if (error) throw new Error(`Could not load team history: ${error.message}`);

  const grouped = new Map<string, Review[]>();
  for (const row of data as ReviewRow[]) {
    const list = grouped.get(row.employee_id) ?? [];
    list.push(toReview(row));
    grouped.set(row.employee_id, list);
  }
  for (const list of grouped.values()) {
    list.sort((a, b) => byPeriodDesc(a.periodMonth, b.periodMonth));
  }
  return grouped;
}

/**
 * Write a review.
 *
 * Upsert, not insert, on (employee_id, period_month). A manager who reopens
 * November to correct a score should get one corrected November, not a second
 * one — and the unique constraint would reject a plain insert anyway, with an
 * error message no manager should have to read.
 */
export async function saveReview(
  draft: ReviewDraft,
  reviewerId: string,
  aiCheck: ReviewCheck | null,
): Promise<Review> {
  const { data, error } = await supabase()
    .from("reviews")
    .upsert(
      {
        employee_id: draft.employeeId,
        reviewer_id: reviewerId,
        period_month: draft.periodMonth,
        output_quality: draft.outputQuality,
        attendance: draft.attendance,
        teamwork: draft.teamwork,
        comment: draft.comment.trim(),
        ai_check: aiCheck,
      },
      { onConflict: "employee_id,period_month" },
    )
    .select(COLUMNS)
    .single();

  if (error) throw new Error(`Could not save the review: ${error.message}`);
  return toReview(data as ReviewRow);
}
