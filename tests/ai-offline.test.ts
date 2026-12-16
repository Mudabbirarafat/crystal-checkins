import { describe, expect, it } from "vitest";
import {
  normalise,
  offlineCheck,
  REPEAT_THRESHOLD,
  wordOverlap,
} from "@/lib/ai/offline";
import { draft, review } from "./fixtures";

describe("normalise", () => {
  it("lowercases and strips punctuation", () => {
    expect(normalise("Great WORK, really!")).toBe("great work really");
  });

  it("collapses runs of whitespace", () => {
    expect(normalise("a   b\n\nc")).toBe("a b c");
  });

  it("handles an empty string", () => {
    expect(normalise("   ")).toBe("");
  });
});

describe("wordOverlap", () => {
  it("is 1 for identical text", () => {
    expect(wordOverlap("the same words", "the same words")).toBe(1);
  });

  it("ignores case and punctuation", () => {
    expect(wordOverlap("Good month!", "good month")).toBe(1);
  });

  it("is 0 for text with nothing in common", () => {
    expect(wordOverlap("alpha beta", "gamma delta")).toBe(0);
  });

  it("is 0 when either side is empty", () => {
    expect(wordOverlap("", "something")).toBe(0);
    expect(wordOverlap("something", "")).toBe(0);
  });

  it("sits in between for partial overlap", () => {
    const score = wordOverlap("alpha beta gamma", "alpha beta delta");
    expect(score).toBeGreaterThan(0);
    expect(score).toBeLessThan(1);
  });

  it("is symmetric", () => {
    expect(wordOverlap("a b c", "a b d")).toBe(wordOverlap("a b d", "a b c"));
  });

  it("clears the repeat threshold for a one-word edit to a long comment", () => {
    const original =
      "Qiang had another reliable month. The analysis work was accurate and delivered on time, and he is always willing to pick up extra when the team is stretched.";
    const reworded = original.replace("reliable", "dependable");
    expect(wordOverlap(original, reworded)).toBeGreaterThanOrEqual(
      REPEAT_THRESHOLD,
    );
  });

  it("stays under the threshold for two genuinely different reviews", () => {
    expect(
      wordOverlap(
        "Shipped the carrier integration a week early with no rollback.",
        "Missed two handovers to the afternoon shift this month.",
      ),
    ).toBeLessThan(REPEAT_THRESHOLD);
  });
});

describe("offlineCheck", () => {
  it("flags a comment that is barely there", () => {
    const check = offlineCheck(draft({ comment: "Good." }), []);
    expect(check.verdict).toBe("needs_work");
    expect(check.issues.map((i) => i.type)).toContain("vague");
    expect(check.questions.length).toBeGreaterThan(0);
  });

  it("flags an exact repeat of a previous month", () => {
    const previous = review({
      periodMonth: "2026-10-01",
      comment:
        "Another reliable month on the analysis work, delivered on time as always, no concerns from me.",
    });
    const check = offlineCheck(
      draft({ comment: previous.comment }),
      [previous],
    );
    expect(check.issues.map((i) => i.type)).toContain("repeats_previous");
    expect(check.issues.find((i) => i.type === "repeats_previous")!.detail).toContain(
      "2026-10",
    );
  });

  it("flags a near-verbatim repeat", () => {
    const previous = review({
      comment:
        "Another reliable month on the analysis work, delivered on time as always, no concerns from me.",
    });
    const check = offlineCheck(
      draft({
        comment: previous.comment.replace("reliable", "dependable"),
      }),
      [previous],
    );
    expect(check.issues.map((i) => i.type)).toContain("repeats_previous");
  });

  it("does not flag a genuinely different comment", () => {
    const previous = review({
      comment: "Shipped the supplier portal rewrite a week early with no rollback.",
    });
    const check = offlineCheck(
      draft({
        comment:
          "Missed two handovers to the afternoon shift this month, so the same issues were worked twice.",
      }),
      [previous],
    );
    expect(check.issues.map((i) => i.type)).not.toContain("repeats_previous");
  });

  it("flags a dimension scored at an extreme that the comment never mentions", () => {
    const check = offlineCheck(
      draft({
        attendance: 1,
        comment:
          "The code quality was excellent this month and every ticket shipped clean.",
      }),
      [],
    );
    const issue = check.issues.find((i) => i.type === "missing_dimension");
    expect(issue).toBeDefined();
    expect(issue!.detail).toContain("Attendance");
  });

  it("does not flag a dimension the comment clearly discusses", () => {
    const check = offlineCheck(
      draft({
        attendance: 1,
        comment:
          "Six late starts this month and one absence with no notice, which left dispatch short twice.",
      }),
      [],
    );
    expect(check.issues.map((i) => i.type)).not.toContain("missing_dimension");
  });

  it("names both dimensions when two are unexplained", () => {
    const check = offlineCheck(
      draft({
        attendance: 1,
        teamwork: 5,
        comment:
          "Every single report they produced this month was accurate and on schedule.",
      }),
      [],
    );
    const issue = check.issues.find((i) => i.type === "missing_dimension")!;
    expect(issue.detail).toContain("Attendance");
    expect(issue.detail).toContain("Teamwork");
  });

  it("leaves a middling score alone even when unmentioned", () => {
    // A 3 is the score nobody asks about, so not mentioning it is not a defect.
    const check = offlineCheck(
      draft({
        attendance: 3,
        outputQuality: 4,
        teamwork: 4,
        comment:
          "Steady delivery across the board this month with no particular highlights.",
      }),
      [],
    );
    expect(check.issues.map((i) => i.type)).not.toContain("missing_dimension");
  });

  it("does not pile a missing-dimension issue onto an almost-empty comment", () => {
    // One useful thing to say, not two. "Your comment is empty" already covers
    // "your comment does not mention attendance".
    const check = offlineCheck(draft({ comment: "Fine.", attendance: 1 }), []);
    expect(check.issues.map((i) => i.type)).toEqual(["vague"]);
  });

  it("passes a specific comment with ordinary scores", () => {
    const check = offlineCheck(draft(), []);
    expect(check.verdict).toBe("ready");
    expect(check.issues).toEqual([]);
  });

  it("always labels itself as the local check", () => {
    expect(offlineCheck(draft(), []).source).toBe("local");
  });

  it("never invents strengths", () => {
    // The offline guard has no way to judge what is good about a comment, so
    // it says nothing rather than guessing.
    expect(offlineCheck(draft(), []).strengths).toEqual([]);
  });

  it("caps issues and questions at three", () => {
    const previous = review({ comment: "Fine." });
    const check = offlineCheck(
      draft({ comment: "Fine.", attendance: 1, teamwork: 1, outputQuality: 1 }),
      [previous],
    );
    expect(check.issues.length).toBeLessThanOrEqual(3);
    expect(check.questions.length).toBeLessThanOrEqual(3);
  });
});
