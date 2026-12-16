import { describe, expect, it } from "vitest";
import { storedCheckSchema } from "@/lib/ai/stored";

const VALID = {
  verdict: "needs_work",
  issues: [{ type: "vague", detail: "No observable behaviour is named." }],
  strengths: ["Honest about the problem"],
  questions: ["What did they ship?"],
  source: "gemini",
};

describe("storedCheckSchema", () => {
  it("accepts a check that came back from the browser intact", () => {
    expect(storedCheckSchema.safeParse(VALID).success).toBe(true);
  });

  it("accepts an offline-guard check", () => {
    expect(
      storedCheckSchema.safeParse({ ...VALID, source: "local" }).success,
    ).toBe(true);
  });

  it("rejects a missing source, so a stored row always says where it came from", () => {
    const { source, ...withoutSource } = VALID;
    void source;
    expect(storedCheckSchema.safeParse(withoutSource).success).toBe(false);
  });

  it("rejects an invented source", () => {
    expect(
      storedCheckSchema.safeParse({ ...VALID, source: "chatgpt" }).success,
    ).toBe(false);
  });

  it("rejects an invented issue type", () => {
    expect(
      storedCheckSchema.safeParse({
        ...VALID,
        issues: [{ type: "tone", detail: "..." }],
      }).success,
    ).toBe(false);
  });

  it("rejects more issues than the UI can show", () => {
    expect(
      storedCheckSchema.safeParse({
        ...VALID,
        issues: Array.from({ length: 4 }, () => ({
          type: "vague",
          detail: "x",
        })),
      }).success,
    ).toBe(false);
  });

  it("rejects arbitrary extra payload smuggled into the column", () => {
    // The column is jsonb, so without a schema a hand-rolled submit could
    // store anything at all in it.
    const result = storedCheckSchema.safeParse({
      ...VALID,
      issues: [{ type: "vague", detail: "a".repeat(500) }],
    });
    expect(result.success).toBe(false);
  });

  it("rejects undefined and null, which is how 'no check was shown' arrives", () => {
    expect(storedCheckSchema.safeParse(undefined).success).toBe(false);
    expect(storedCheckSchema.safeParse(null).success).toBe(false);
  });

  it("accepts empty lists", () => {
    expect(
      storedCheckSchema.safeParse({
        verdict: "ready",
        issues: [],
        strengths: [],
        questions: [],
        source: "gemini",
      }).success,
    ).toBe(true);
  });
});
