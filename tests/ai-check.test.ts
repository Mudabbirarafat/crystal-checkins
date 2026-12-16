import { describe, expect, it, vi } from "vitest";
import { checkReview, mergeChecks } from "@/lib/ai/check";
import type { ReviewCheck } from "@/lib/types";
import { draft, review } from "./fixtures";

const MODEL_READY = JSON.stringify({
  verdict: "ready",
  issues: [],
  strengths: ["Names the specific project"],
  questions: [],
});

const MODEL_VAGUE = JSON.stringify({
  verdict: "needs_work",
  issues: [{ type: "vague", detail: "No observable behaviour is named." }],
  strengths: [],
  questions: ["What did they actually do?"],
});

const available = () => true;
const unavailable = () => false;

describe("checkReview", () => {
  it("uses the model when it is available", async () => {
    const callModel = vi.fn().mockResolvedValue(MODEL_READY);
    const check = await checkReview(draft(), "Chen Wei", [], {
      callModel,
      modelAvailable: available,
    });

    expect(callModel).toHaveBeenCalledOnce();
    expect(check.source).toBe("gemini");
    expect(check.strengths).toEqual(["Names the specific project"]);
  });

  it("passes the employee name and the scores into the prompt", async () => {
    const callModel = vi.fn().mockResolvedValue(MODEL_READY);
    await checkReview(draft({ attendance: 2 }), "Chen Wei", [], {
      callModel,
      modelAvailable: available,
    });

    const prompt = callModel.mock.calls[0][0] as string;
    expect(prompt).toContain("Chen Wei");
    expect(prompt).toContain("Attendance: 2/5");
    expect(prompt).toContain("November 2026");
  });

  it("does not call the model for a comment that is too short to judge", async () => {
    // Spending free-tier quota to be told an empty box is empty.
    const callModel = vi.fn();
    const check = await checkReview(draft({ comment: "Good." }), "Chen Wei", [], {
      callModel,
      modelAvailable: available,
    });

    expect(callModel).not.toHaveBeenCalled();
    expect(check.source).toBe("local");
    expect(check.verdict).toBe("needs_work");
  });

  it("falls back to the offline guard when no key is configured", async () => {
    const callModel = vi.fn();
    const check = await checkReview(draft(), "Chen Wei", [], {
      callModel,
      modelAvailable: unavailable,
    });

    expect(callModel).not.toHaveBeenCalled();
    expect(check.source).toBe("local");
  });

  it("falls back, and does not throw, when the model call fails", async () => {
    const onError = vi.fn();
    const check = await checkReview(draft(), "Chen Wei", [], {
      callModel: vi.fn().mockRejectedValue(new Error("503 from Gemini")),
      modelAvailable: available,
      onError,
    });

    expect(check.source).toBe("local");
    expect(onError).toHaveBeenCalledOnce();
  });

  it("falls back when the model returns something unparseable", async () => {
    const check = await checkReview(draft(), "Chen Wei", [], {
      callModel: vi.fn().mockResolvedValue("sure, that review looks great!"),
      modelAvailable: available,
      onError: vi.fn(),
    });

    expect(check.source).toBe("local");
  });

  it("still finds a verbatim repeat when the model is unreachable", async () => {
    // The point of keeping an offline guard at all.
    const previous = review({
      comment:
        "Another reliable month on the analysis work, delivered on time as always, no concerns from me.",
    });
    const check = await checkReview(
      draft({ comment: previous.comment }),
      "Qiang Liu",
      [previous],
      { modelAvailable: unavailable },
    );

    expect(check.source).toBe("local");
    expect(check.issues.map((i) => i.type)).toContain("repeats_previous");
  });

  it("limits how much history the model is shown", async () => {
    const callModel = vi.fn().mockResolvedValue(MODEL_READY);
    const history = [
      review({ periodMonth: "2026-10-01", comment: "October comment here." }),
      review({ periodMonth: "2026-09-01", comment: "September comment here." }),
      review({ periodMonth: "2026-08-01", comment: "August comment here." }),
      review({ periodMonth: "2026-07-01", comment: "July comment here." }),
      review({ periodMonth: "2026-06-01", comment: "June comment here." }),
    ];

    await checkReview(draft(), "Chen Wei", history, {
      callModel,
      modelAvailable: available,
    });

    const prompt = callModel.mock.calls[0][0] as string;
    expect(prompt).toContain("October comment here.");
    expect(prompt).toContain("July comment here.");
    expect(prompt).not.toContain("June comment here.");
  });

  it("tells the model when there is no history to compare against", async () => {
    const callModel = vi.fn().mockResolvedValue(MODEL_READY);
    await checkReview(draft(), "Tanvi Joshi", [], {
      callModel,
      modelAvailable: available,
    });

    expect(callModel.mock.calls[0][0]).toContain("first review on record");
  });

  it("returns the model's finding when the model is the one that found it", async () => {
    const check = await checkReview(draft(), "Chen Wei", [], {
      callModel: vi.fn().mockResolvedValue(MODEL_VAGUE),
      modelAvailable: available,
    });

    expect(check.verdict).toBe("needs_work");
    expect(check.issues.map((i) => i.type)).toEqual(["vague"]);
  });

  it("adds a measured repeat the model missed", async () => {
    const previous = review({
      comment:
        "Another reliable month on the analysis work, delivered on time as always, no concerns from me.",
    });

    const check = await checkReview(
      draft({ comment: previous.comment }),
      "Qiang Liu",
      [previous],
      { callModel: vi.fn().mockResolvedValue(MODEL_READY), modelAvailable: available },
    );

    expect(check.verdict).toBe("needs_work");
    expect(check.issues.map((i) => i.type)).toContain("repeats_previous");
    // Still the model's answer otherwise.
    expect(check.source).toBe("gemini");
    expect(check.strengths).toEqual(["Names the specific project"]);
  });
});

describe("mergeChecks", () => {
  const model: ReviewCheck = {
    verdict: "ready",
    issues: [],
    strengths: ["Specific"],
    questions: [],
    source: "gemini",
  };

  const localWithRepeat: ReviewCheck = {
    verdict: "needs_work",
    issues: [{ type: "repeats_previous", detail: "Same as 2026-10." }],
    strengths: [],
    questions: ["What changed?"],
    source: "local",
  };

  const localClean: ReviewCheck = {
    verdict: "ready",
    issues: [],
    strengths: [],
    questions: [],
    source: "local",
  };

  it("returns the model's answer untouched when the guard found nothing", () => {
    expect(mergeChecks(model, localClean)).toBe(model);
  });

  it("adds the repeat finding when the model missed it", () => {
    const merged = mergeChecks(model, localWithRepeat);
    expect(merged.issues).toHaveLength(1);
    expect(merged.issues[0].type).toBe("repeats_previous");
    expect(merged.verdict).toBe("needs_work");
  });

  it("does not duplicate a repeat the model already found", () => {
    const modelSawIt: ReviewCheck = {
      ...model,
      verdict: "needs_work",
      issues: [{ type: "repeats_previous", detail: "The model's wording." }],
    };
    const merged = mergeChecks(modelSawIt, localWithRepeat);
    expect(merged.issues).toHaveLength(1);
    expect(merged.issues[0].detail).toBe("The model's wording.");
  });

  it("keeps the merged list within the three-issue cap", () => {
    const busy: ReviewCheck = {
      ...model,
      verdict: "needs_work",
      issues: [
        { type: "vague", detail: "a" },
        { type: "no_example", detail: "b" },
        { type: "no_next_step", detail: "c" },
      ],
    };
    expect(mergeChecks(busy, localWithRepeat).issues).toHaveLength(3);
  });

  it("does not merge the guard's other issue types", () => {
    // The model reads vagueness better than a keyword list does; showing both
    // would mean two sentences about one defect.
    const localVague: ReviewCheck = {
      ...localClean,
      verdict: "needs_work",
      issues: [{ type: "vague", detail: "Keyword-based guess." }],
    };
    expect(mergeChecks(model, localVague)).toBe(model);
  });
});
