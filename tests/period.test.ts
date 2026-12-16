import { describe, expect, it } from "vitest";
import {
  byPeriodDesc,
  currentReviewPeriod,
  formatPeriod,
  formatPeriodShort,
  isPeriodMonth,
  parsePeriod,
  periodMonth,
  recentPeriods,
  shiftPeriod,
} from "@/lib/period";

describe("isPeriodMonth", () => {
  it("accepts the first of a month", () => {
    expect(isPeriodMonth("2026-11-01")).toBe(true);
    expect(isPeriodMonth("1999-01-01")).toBe(true);
  });

  it("rejects any other day", () => {
    expect(isPeriodMonth("2026-11-14")).toBe(false);
    expect(isPeriodMonth("2026-11-30")).toBe(false);
  });

  it("rejects a month outside 1-12", () => {
    expect(isPeriodMonth("2026-00-01")).toBe(false);
    expect(isPeriodMonth("2026-13-01")).toBe(false);
  });

  it("rejects things that are not period strings at all", () => {
    expect(isPeriodMonth("")).toBe(false);
    expect(isPeriodMonth("November 2026")).toBe(false);
    expect(isPeriodMonth("2026-11")).toBe(false);
    expect(isPeriodMonth(20261101)).toBe(false);
    expect(isPeriodMonth(null)).toBe(false);
    expect(isPeriodMonth(undefined)).toBe(false);
  });

  it("rejects a full timestamp", () => {
    expect(isPeriodMonth("2026-11-01T00:00:00Z")).toBe(false);
  });
});

describe("periodMonth / parsePeriod", () => {
  it("pads single-digit months", () => {
    expect(periodMonth(2026, 3)).toBe("2026-03-01");
  });

  it("round-trips", () => {
    expect(parsePeriod(periodMonth(2026, 11))).toEqual({ year: 2026, month: 11 });
  });

  it("throws on a malformed period", () => {
    expect(() => parsePeriod("2026-11-14")).toThrow(/Not a period month/);
  });
});

describe("shiftPeriod", () => {
  it("moves back within a year", () => {
    expect(shiftPeriod("2026-11-01", -1)).toBe("2026-10-01");
    expect(shiftPeriod("2026-11-01", -3)).toBe("2026-08-01");
  });

  it("moves forward within a year", () => {
    expect(shiftPeriod("2026-01-01", 2)).toBe("2026-03-01");
  });

  it("crosses the year boundary backwards", () => {
    expect(shiftPeriod("2026-01-01", -1)).toBe("2025-12-01");
    expect(shiftPeriod("2026-02-01", -3)).toBe("2025-11-01");
  });

  it("crosses the year boundary forwards", () => {
    expect(shiftPeriod("2026-12-01", 1)).toBe("2027-01-01");
    expect(shiftPeriod("2026-11-01", 14)).toBe("2028-01-01");
  });

  it("is a no-op for zero", () => {
    expect(shiftPeriod("2026-07-01", 0)).toBe("2026-07-01");
  });
});

describe("currentReviewPeriod", () => {
  it("is the month before the one we are in", () => {
    expect(currentReviewPeriod(new Date(2026, 11, 16))).toBe("2026-11-01");
    expect(currentReviewPeriod(new Date(2026, 6, 2))).toBe("2026-06-01");
  });

  it("rolls back into the previous year in January", () => {
    expect(currentReviewPeriod(new Date(2027, 0, 4))).toBe("2026-12-01");
  });

  it("does not shift with the local time of day", () => {
    // The bug this guards against is treating a period as a Date: midnight UTC
    // on the first is the previous month in any zone behind UTC.
    expect(currentReviewPeriod(new Date(2026, 11, 1, 0, 30))).toBe("2026-11-01");
    expect(currentReviewPeriod(new Date(2026, 11, 31, 23, 59))).toBe("2026-11-01");
  });
});

describe("recentPeriods", () => {
  it("returns the window oldest first, ending at the given period", () => {
    expect(recentPeriods("2026-11-01", 3)).toEqual([
      "2026-09-01",
      "2026-10-01",
      "2026-11-01",
    ]);
  });

  it("returns just the period itself for a window of one", () => {
    expect(recentPeriods("2026-11-01", 1)).toEqual(["2026-11-01"]);
  });

  it("returns an empty list for a window of zero", () => {
    expect(recentPeriods("2026-11-01", 0)).toEqual([]);
  });
});

describe("formatting", () => {
  it("writes a readable month", () => {
    expect(formatPeriod("2026-11-01")).toBe("November 2026");
    expect(formatPeriod("2026-01-01")).toBe("January 2026");
  });

  it("abbreviates for chart axes", () => {
    expect(formatPeriodShort("2026-09-01")).toBe("Sep 2026");
  });
});

describe("byPeriodDesc", () => {
  it("sorts newest first", () => {
    const sorted = ["2026-07-01", "2026-11-01", "2026-09-01"].sort(byPeriodDesc);
    expect(sorted).toEqual(["2026-11-01", "2026-09-01", "2026-07-01"]);
  });

  it("treats equal periods as equal", () => {
    expect(byPeriodDesc("2026-07-01", "2026-07-01")).toBe(0);
  });
});
