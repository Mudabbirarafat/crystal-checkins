import { describe, expect, it } from "vitest";
import {
  parseCheck,
  stripCodeFence,
  UnusableModelOutput,
} from "@/lib/ai/parse";

const GOOD = JSON.stringify({
  verdict: "needs_work",
  issues: [{ type: "vague", detail: "No specific behaviour is named." }],
  strengths: ["Honest about the attendance problem"],
  questions: ["What did they actually ship this month?"],
});

describe("stripCodeFence", () => {
  it("leaves bare JSON alone", () => {
    expect(stripCodeFence('{"a":1}')).toBe('{"a":1}');
  });

  it("removes a ```json fence", () => {
    expect(stripCodeFence('```json\n{"a":1}\n```')).toBe('{"a":1}');
  });

  it("removes a bare ``` fence", () => {
    expect(stripCodeFence('```\n{"a":1}\n```')).toBe('{"a":1}');
  });

  it("trims surrounding whitespace", () => {
    expect(stripCodeFence('  \n {"a":1} \n ')).toBe('{"a":1}');
  });
});

describe("parseCheck", () => {
  it("reads a well-formed response", () => {
    const check = parseCheck(GOOD);
    expect(check.verdict).toBe("needs_work");
    expect(check.issues).toHaveLength(1);
    expect(check.strengths).toEqual(["Honest about the attendance problem"]);
    expect(check.questions).toHaveLength(1);
    expect(check.source).toBe("gemini");
  });

  it("reads a response the model wrapped in a code fence", () => {
    expect(parseCheck(`\`\`\`json\n${GOOD}\n\`\`\``).issues).toHaveLength(1);
  });

  it("throws on text that is not JSON", () => {
    expect(() => parseCheck("I think this review is fine!")).toThrow(
      UnusableModelOutput,
    );
  });

  it("throws on an empty response", () => {
    expect(() => parseCheck("")).toThrow(UnusableModelOutput);
  });

  it("throws when a required field is missing", () => {
    expect(() => parseCheck(JSON.stringify({ issues: [] }))).toThrow(
      UnusableModelOutput,
    );
  });

  it("throws when the verdict is not one of the two allowed values", () => {
    expect(() =>
      parseCheck(
        JSON.stringify({
          verdict: "excellent",
          issues: [],
          strengths: [],
          questions: [],
        }),
      ),
    ).toThrow(UnusableModelOutput);
  });

  it("defaults missing arrays rather than failing", () => {
    const check = parseCheck(JSON.stringify({ verdict: "ready" }));
    expect(check.issues).toEqual([]);
    expect(check.strengths).toEqual([]);
    expect(check.questions).toEqual([]);
  });

  describe("derives the verdict from the issues rather than trusting it", () => {
    it("downgrades 'ready' when the model also listed an issue", () => {
      const check = parseCheck(
        JSON.stringify({
          verdict: "ready",
          issues: [{ type: "vague", detail: "Nothing concrete." }],
          strengths: [],
          questions: [],
        }),
      );
      expect(check.verdict).toBe("needs_work");
    });

    it("upgrades 'needs_work' when nothing survived validation", () => {
      const check = parseCheck(
        JSON.stringify({
          verdict: "needs_work",
          issues: [{ type: "not_a_real_type", detail: "..." }],
          strengths: [],
          questions: [],
        }),
      );
      expect(check.verdict).toBe("ready");
      expect(check.issues).toEqual([]);
    });
  });

  describe("cleaning up what the model sent", () => {
    it("drops issues with an unknown type", () => {
      const check = parseCheck(
        JSON.stringify({
          verdict: "needs_work",
          issues: [
            { type: "vague", detail: "Fine." },
            { type: "tone_problem", detail: "Invented type." },
          ],
          strengths: [],
          questions: [],
        }),
      );
      expect(check.issues.map((i) => i.type)).toEqual(["vague"]);
    });

    it("drops issues with an empty detail", () => {
      const check = parseCheck(
        JSON.stringify({
          verdict: "needs_work",
          issues: [{ type: "vague", detail: "   " }],
          strengths: [],
          questions: [],
        }),
      );
      expect(check.issues).toEqual([]);
    });

    it("keeps only the first of each issue type", () => {
      const check = parseCheck(
        JSON.stringify({
          verdict: "needs_work",
          issues: [
            { type: "vague", detail: "First." },
            { type: "vague", detail: "Second, same type." },
          ],
          strengths: [],
          questions: [],
        }),
      );
      expect(check.issues).toHaveLength(1);
      expect(check.issues[0].detail).toBe("First.");
    });

    it("caps issues at three however many the model sent", () => {
      const check = parseCheck(
        JSON.stringify({
          verdict: "needs_work",
          issues: [
            { type: "vague", detail: "a" },
            { type: "no_example", detail: "b" },
            { type: "no_next_step", detail: "c" },
            { type: "missing_dimension", detail: "d" },
            { type: "contradicts_score", detail: "e" },
          ],
          strengths: [],
          questions: [],
        }),
      );
      expect(check.issues).toHaveLength(3);
    });

    it("caps questions at three and strengths at two", () => {
      const check = parseCheck(
        JSON.stringify({
          verdict: "ready",
          issues: [],
          strengths: ["one", "two", "three", "four"],
          questions: ["a", "b", "c", "d", "e"],
        }),
      );
      expect(check.strengths).toHaveLength(2);
      expect(check.questions).toHaveLength(3);
    });

    it("drops non-string entries from the string lists", () => {
      const check = parseCheck(
        JSON.stringify({
          verdict: "ready",
          issues: [],
          strengths: ["real", 42, null, { nested: true }],
          questions: [],
        }),
      );
      expect(check.strengths).toEqual(["real"]);
    });

    it("trims whitespace and drops blanks", () => {
      const check = parseCheck(
        JSON.stringify({
          verdict: "ready",
          issues: [],
          strengths: ["  padded  ", "   "],
          questions: [],
        }),
      );
      expect(check.strengths).toEqual(["padded"]);
    });

    it("drops an absurdly long string rather than rendering it", () => {
      const check = parseCheck(
        JSON.stringify({
          verdict: "ready",
          issues: [],
          strengths: ["x".repeat(500)],
          questions: [],
        }),
      );
      expect(check.strengths).toEqual([]);
    });
  });
});
