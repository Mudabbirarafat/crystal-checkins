import { z } from "zod";
import { isPeriodMonth } from "./period";
import type { Score } from "./types";

/**
 * Request validation.
 *
 * Every route handler parses its body through one of these before it touches
 * the database. The scores arrive from radio buttons and the comment from a
 * textarea, so in the happy path they are always well-formed — these exist for
 * the unhappy path, where the body is whatever someone decided to POST.
 */

/**
 * A score, narrowed to the `Score` union on the way out.
 *
 * The cast is safe because it only runs after int/min/max have passed, and it
 * is worth doing here rather than at the call sites: without it every route
 * handler would hold a bare `number` and have to re-narrow it, which is where
 * a 7 eventually gets through. `z.union` of five literals would narrow too,
 * but gives "Invalid input" instead of a sentence a manager could read.
 */
const scoreSchema = z
  .number()
  .int("Scores must be whole numbers")
  .min(1, "Scores run from 1 to 5")
  .max(5, "Scores run from 1 to 5")
  .transform((value) => value as Score);

const uuidSchema = z.string().uuid("Not a valid person id");

const periodSchema = z
  .string()
  .refine(isPeriodMonth, "Period must be the first day of a month, e.g. 2026-11-01");

/**
 * The comment floor is 25 characters.
 *
 * This is deliberately low. It is a guard against an empty or accidental
 * submit, not a quality bar — quality is the AI reviewer's job, and it
 * advises rather than blocks. A hard minimum long enough to enforce quality
 * would just teach managers to pad, which is the behaviour this whole tool is
 * trying to stop.
 */
export const COMMENT_MIN = 25;
export const COMMENT_MAX = 4000;

export const reviewDraftSchema = z.object({
  employeeId: uuidSchema,
  periodMonth: periodSchema,
  outputQuality: scoreSchema,
  attendance: scoreSchema,
  teamwork: scoreSchema,
  comment: z
    .string()
    .trim()
    .min(COMMENT_MIN, `Write at least ${COMMENT_MIN} characters of feedback`)
    .max(COMMENT_MAX, "That comment is longer than this form accepts"),
});

/**
 * The check endpoint takes a draft that is not yet submittable — a manager
 * should be able to ask "is this good enough?" of a comment that is too short,
 * and get told that it is too short.
 */
export const checkRequestSchema = z.object({
  employeeId: uuidSchema,
  periodMonth: periodSchema,
  outputQuality: scoreSchema,
  attendance: scoreSchema,
  teamwork: scoreSchema,
  comment: z.string().max(COMMENT_MAX),
});

export const loginSchema = z.object({
  personId: uuidSchema,
  password: z.string().min(1, "Enter the demo password"),
});

/** Turn a ZodError into one human sentence for the UI. */
export function firstError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "That request did not look right";
}
