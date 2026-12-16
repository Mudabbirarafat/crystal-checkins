import { describe, expect, it } from "vitest";
import {
  buildCheckPrompt,
  RESPONSE_SCHEMA,
  SYSTEM_INSTRUCTION,
} from "@/lib/ai/prompt";
import { draft, review } from "./fixtures";

describe("SYSTEM_INSTRUCTION", () => {
  it("tells the model it is judging the feedback, not the employee", () => {
    expect(SYSTEM_INSTRUCTION).toMatch(/do not assess employees/i);
  });

  it("forbids writing replacement feedback", () => {
    // The rule the whole design rests on. If this line goes, the feature
    // becomes the AI-generated filler the brief warns against.
    expect(SYSTEM_INSTRUCTION).toMatch(/never write replacement feedback/i);
  });

  it("forbids inventing facts about the employee", () => {
    expect(SYSTEM_INSTRUCTION).toMatch(/never invent facts/i);
  });

  it("documents every issue type the parser accepts", () => {
    for (const type of [
      "vague",
      "no_example",
      "contradicts_score",
      "repeats_previous",
      "missing_dimension",
      "no_next_step",
    ]) {
      expect(SYSTEM_INSTRUCTION).toContain(type);
    }
  });
});

describe("buildCheckPrompt", () => {
  it("includes all three scores with their labels", () => {
    const prompt = buildCheckPrompt(
      draft({ outputQuality: 5, attendance: 2, teamwork: 3 }),
      "Chen Wei",
      [],
    );
    expect(prompt).toContain("Output Quality: 5/5");
    expect(prompt).toContain("Attendance: 2/5");
    expect(prompt).toContain("Teamwork: 3/5");
    expect(prompt).toContain("Below expectation");
  });

  it("includes the employee's name and the period in words", () => {
    const prompt = buildCheckPrompt(draft(), "Chen Wei", []);
    expect(prompt).toContain("EMPLOYEE: Chen Wei");
    expect(prompt).toContain("November 2026");
  });

  it("includes the draft comment verbatim", () => {
    const comment = "A very specific thing happened on the 14th.";
    expect(buildCheckPrompt(draft({ comment }), "Chen Wei", [])).toContain(
      comment,
    );
  });

  it("says plainly when there is no history", () => {
    expect(buildCheckPrompt(draft(), "Tanvi Joshi", [])).toContain(
      "first review on record",
    );
  });

  it("lists history oldest first, so a trend reads left to right", () => {
    const prompt = buildCheckPrompt(draft(), "Chen Wei", [
      review({ periodMonth: "2026-10-01", comment: "The most recent one." }),
      review({ periodMonth: "2026-09-01", comment: "The older one." }),
    ]);

    expect(prompt.indexOf("The older one.")).toBeLessThan(
      prompt.indexOf("The most recent one."),
    );
  });

  it("includes each previous month's scores, not just its comment", () => {
    const prompt = buildCheckPrompt(draft(), "Chen Wei", [
      review({ periodMonth: "2026-10-01", teamwork: 2 }),
    ]);
    expect(prompt).toContain("October 2026");
    expect(prompt).toContain("Teamwork 2/5");
  });

  it("calls out last month's scores separately for comparison", () => {
    const prompt = buildCheckPrompt(draft(), "Chen Wei", [
      review({ periodMonth: "2026-10-01", attendance: 1 }),
    ]);
    expect(prompt).toMatch(/LAST MONTH'S SCORES[\s\S]*Attendance 1\/5/);
  });

  it("omits the comparison line when there is no previous month", () => {
    expect(buildCheckPrompt(draft(), "Tanvi Joshi", [])).not.toContain(
      "LAST MONTH'S SCORES",
    );
  });

  it("trims the comment so stray whitespace does not reach the model", () => {
    const prompt = buildCheckPrompt(
      draft({ comment: "   padded comment here, long enough to pass.   " }),
      "Chen Wei",
      [],
    );
    expect(prompt).toContain('"""\npadded comment here');
  });
});

describe("RESPONSE_SCHEMA", () => {
  it("requires exactly the four fields the parser reads", () => {
    expect(RESPONSE_SCHEMA.required).toEqual([
      "verdict",
      "issues",
      "strengths",
      "questions",
    ]);
  });

  it("constrains the verdict to the two values the app renders", () => {
    expect(RESPONSE_SCHEMA.properties.verdict.enum).toEqual([
      "ready",
      "needs_work",
    ]);
  });

  it("constrains issue types to the ones ISSUE_LABELS can render", () => {
    expect(RESPONSE_SCHEMA.properties.issues.items.properties.type.enum).toEqual(
      [
        "vague",
        "no_example",
        "contradicts_score",
        "repeats_previous",
        "missing_dimension",
        "no_next_step",
      ],
    );
  });
});
