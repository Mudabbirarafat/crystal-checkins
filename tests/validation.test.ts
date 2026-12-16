import { describe, expect, it } from "vitest";
import {
  checkRequestSchema,
  COMMENT_MAX,
  COMMENT_MIN,
  firstError,
  loginSchema,
  reviewDraftSchema,
} from "@/lib/validation";

const VALID = {
  employeeId: "22222222-2222-4222-8222-000000000001",
  periodMonth: "2026-11-01",
  outputQuality: 4,
  attendance: 3,
  teamwork: 5,
  comment: "Shipped the reconciliation work on time and documented it well.",
};

describe("reviewDraftSchema", () => {
  it("accepts a well-formed draft", () => {
    expect(reviewDraftSchema.safeParse(VALID).success).toBe(true);
  });

  it("trims the comment before measuring it", () => {
    const parsed = reviewDraftSchema.parse({
      ...VALID,
      comment: `   ${VALID.comment}   `,
    });
    expect(parsed.comment).toBe(VALID.comment);
  });

  it("rejects whitespace padded out to the minimum length", () => {
    const result = reviewDraftSchema.safeParse({
      ...VALID,
      comment: " ".repeat(COMMENT_MIN + 10),
    });
    expect(result.success).toBe(false);
  });

  it("rejects a comment under the floor", () => {
    const result = reviewDraftSchema.safeParse({ ...VALID, comment: "Good." });
    expect(result.success).toBe(false);
    expect(firstError(result.error!)).toMatch(/at least 25/);
  });

  it("rejects a comment past the ceiling", () => {
    const result = reviewDraftSchema.safeParse({
      ...VALID,
      comment: "a".repeat(COMMENT_MAX + 1),
    });
    expect(result.success).toBe(false);
  });

  it.each([0, 6, -1, 100])("rejects an out-of-range score (%i)", (score) => {
    expect(
      reviewDraftSchema.safeParse({ ...VALID, outputQuality: score }).success,
    ).toBe(false);
  });

  it.each([1, 2, 3, 4, 5])("accepts score %i", (score) => {
    expect(
      reviewDraftSchema.safeParse({
        ...VALID,
        outputQuality: score,
        attendance: score,
        teamwork: score,
      }).success,
    ).toBe(true);
  });

  it("rejects a fractional score", () => {
    expect(
      reviewDraftSchema.safeParse({ ...VALID, teamwork: 4.5 }).success,
    ).toBe(false);
  });

  it("rejects a score sent as a string", () => {
    expect(
      reviewDraftSchema.safeParse({ ...VALID, attendance: "4" }).success,
    ).toBe(false);
  });

  it("rejects a period that is not the first of a month", () => {
    const result = reviewDraftSchema.safeParse({
      ...VALID,
      periodMonth: "2026-11-14",
    });
    expect(result.success).toBe(false);
    expect(firstError(result.error!)).toMatch(/first day of a month/);
  });

  it("rejects an employee id that is not a uuid", () => {
    expect(
      reviewDraftSchema.safeParse({ ...VALID, employeeId: "aarav" }).success,
    ).toBe(false);
  });

  it("rejects missing fields", () => {
    expect(reviewDraftSchema.safeParse({}).success).toBe(false);
  });

  it("rejects a non-object body", () => {
    expect(reviewDraftSchema.safeParse("not a draft").success).toBe(false);
    expect(reviewDraftSchema.safeParse(null).success).toBe(false);
  });
});

describe("checkRequestSchema", () => {
  it("accepts a comment that is still too short to submit", () => {
    // Asking "is this good enough?" of two words should get an answer, not a
    // validation error.
    const result = checkRequestSchema.safeParse({ ...VALID, comment: "Good." });
    expect(result.success).toBe(true);
  });

  it("accepts an empty comment", () => {
    expect(checkRequestSchema.safeParse({ ...VALID, comment: "" }).success).toBe(
      true,
    );
  });

  it("still enforces the scores and the period", () => {
    expect(
      checkRequestSchema.safeParse({ ...VALID, outputQuality: 9 }).success,
    ).toBe(false);
    expect(
      checkRequestSchema.safeParse({ ...VALID, periodMonth: "2026-11" }).success,
    ).toBe(false);
  });
});

describe("loginSchema", () => {
  it("accepts a person id and a password", () => {
    expect(
      loginSchema.safeParse({ personId: VALID.employeeId, password: "x" })
        .success,
    ).toBe(true);
  });

  it("rejects an empty password", () => {
    expect(
      loginSchema.safeParse({ personId: VALID.employeeId, password: "" })
        .success,
    ).toBe(false);
  });

  it("rejects a person id that is not a uuid", () => {
    expect(
      loginSchema.safeParse({ personId: "priya", password: "x" }).success,
    ).toBe(false);
  });
});
