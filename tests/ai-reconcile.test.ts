import { describe, expect, it, vi } from "vitest";
import { reconcile, REPEAT_FLOOR, type Dropped } from "@/lib/ai/reconcile";
import type { CheckIssue, ReviewCheck } from "@/lib/types";
import { draft, review } from "./fixtures";

function check(issues: CheckIssue[]): ReviewCheck {
  return {
    verdict: issues.length > 0 ? "needs_work" : "ready",
    issues,
    strengths: ["Names a specific piece of work"],
    questions: ["What would a 5 have looked like?"],
    source: "gemini",
  };
}

const MISSING: CheckIssue = {
  type: "missing_dimension",
  detail: "The comment does not address Attendance or Teamwork, both scored 4/5.",
};

const REPEATS: CheckIssue = {
  type: "repeats_previous",
  detail: "The previous review already covered this ground.",
};

const VAGUE: CheckIssue = {
  type: "vague",
  detail: "'Good month' does not say what was good.",
};

describe("reconcile", () => {
  describe("missing_dimension", () => {
    it("drops it when nothing is scored at an extreme", () => {
      const result = reconcile(
        check([MISSING]),
        draft({ outputQuality: 4, attendance: 4, teamwork: 3 }),
        [],
      );

      expect(result.issues).toEqual([]);
      expect(result.verdict).toBe("ready");
    });

    it("keeps it when a dimension is scored 5", () => {
      const result = reconcile(check([MISSING]), draft({ outputQuality: 5 }), []);

      expect(result.issues).toEqual([MISSING]);
      expect(result.verdict).toBe("needs_work");
    });

    it("keeps it when a dimension is scored 2", () => {
      expect(reconcile(check([MISSING]), draft({ teamwork: 2 }), []).issues).toEqual([MISSING]);
    });

    it("keeps it when a dimension is scored 1", () => {
      expect(reconcile(check([MISSING]), draft({ attendance: 1 }), []).issues).toEqual([MISSING]);
    });

    it("treats 3 and 4 as unremarkable", () => {
      const result = reconcile(
        check([MISSING]),
        draft({ outputQuality: 3, attendance: 4, teamwork: 3 }),
        [],
      );

      expect(result.issues).toEqual([]);
    });
  });

  describe("repeats_previous", () => {
    it("drops it when no previous comment resembles the draft", () => {
      const history = [
        review({ comment: "Entirely different ground, about invoicing accuracy and nothing else." }),
      ];

      const result = reconcile(check([REPEATS]), draft(), history);

      expect(result.issues).toEqual([]);
      expect(result.verdict).toBe("ready");
    });

    it("drops it when there is no history at all", () => {
      expect(reconcile(check([REPEATS]), draft(), []).issues).toEqual([]);
    });

    it("keeps it when a previous comment is word-for-word the draft", () => {
      const d = draft();
      const result = reconcile(check([REPEATS]), d, [review({ comment: d.comment })]);

      expect(result.issues).toEqual([REPEATS]);
    });

    it("keeps it for a reworded repeat the model alone can see", () => {
      // Overlapping enough to clear the floor, short of the offline guard's
      // own 0.8 threshold. This band is the model's to judge, not a string
      // comparison's, so reconcile must not take it away.
      const d = draft({
        comment:
          "Shipped the ingestion rewrite on time and the tests caught regressions before the release.",
      });
      const history = [
        review({
          comment:
            "Shipped the ingestion rewrite on time and the tests caught two regressions before release.",
        }),
      ];

      expect(reconcile(check([REPEATS]), d, history).issues).toEqual([REPEATS]);
    });
  });

  describe("everything else", () => {
    it("never touches issue types it cannot check", () => {
      const result = reconcile(check([VAGUE]), draft(), []);

      expect(result.issues).toEqual([VAGUE]);
      expect(result.verdict).toBe("needs_work");
    });

    it("returns the same object when nothing is dropped", () => {
      const input = check([VAGUE]);

      expect(reconcile(input, draft(), [])).toBe(input);
    });

    it("keeps strengths, questions and source when it drops an issue", () => {
      const input = check([MISSING]);
      const result = reconcile(input, draft(), []);

      expect(result.strengths).toEqual(input.strengths);
      expect(result.questions).toEqual(input.questions);
      expect(result.source).toBe("gemini");
    });

    it("drops only the unsupportable issue, not the rest", () => {
      const result = reconcile(check([VAGUE, MISSING]), draft(), []);

      expect(result.issues).toEqual([VAGUE]);
      expect(result.verdict).toBe("needs_work");
    });

    it("never invents an issue", () => {
      const result = reconcile(check([]), draft({ teamwork: 1 }), []);

      expect(result.issues).toEqual([]);
      expect(result.verdict).toBe("ready");
    });

    it("never rewrites the model's own wording", () => {
      expect(reconcile(check([VAGUE]), draft(), []).issues[0]!.detail).toBe(VAGUE.detail);
    });
  });

  describe("reporting", () => {
    it("says what it dropped and why", () => {
      const dropped: Dropped[] = [];
      reconcile(check([MISSING, REPEATS]), draft(), [], (d) => dropped.push(d));

      expect(dropped.map((d) => d.type)).toEqual(["missing_dimension", "repeats_previous"]);
      expect(dropped[0]!.reason).toContain("extreme");
      expect(dropped[1]!.reason).toContain(String(REPEAT_FLOOR));
    });

    it("stays quiet when it drops nothing", () => {
      const onDrop = vi.fn();
      reconcile(check([VAGUE]), draft(), [], onDrop);

      expect(onDrop).not.toHaveBeenCalled();
    });

    it("works without a reporter", () => {
      expect(() => reconcile(check([MISSING]), draft(), [])).not.toThrow();
    });
  });
});
