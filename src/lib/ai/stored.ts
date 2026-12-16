import { z } from "zod";

/**
 * The shape of an `ai_check` value on its way into the database.
 *
 * Separate from parse.ts, which validates raw *model* output. This validates
 * a check that has already been through parse.ts, been rendered to a manager,
 * and is coming back from the browser attached to a submit. Same fields,
 * different trust boundary — and this one additionally carries `source`, so a
 * row can later be read as "this verdict came from the model" or "the model
 * was unreachable and only the offline guard ran".
 */
export const storedCheckSchema = z.object({
  verdict: z.enum(["ready", "needs_work"]),
  issues: z
    .array(
      z.object({
        type: z.enum([
          "vague",
          "no_example",
          "contradicts_score",
          "repeats_previous",
          "missing_dimension",
          "no_next_step",
        ]),
        detail: z.string().trim().min(1).max(400),
      }),
    )
    .max(3),
  strengths: z.array(z.string().trim().min(1).max(400)).max(2),
  questions: z.array(z.string().trim().min(1).max(400)).max(3),
  source: z.enum(["gemini", "local"]),
});
