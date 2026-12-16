import { describe, expect, it } from "vitest";
import {
  canReview,
  EMPLOYEES,
  findPerson,
  MANAGERS,
  PEOPLE,
  reportsOf,
} from "@/lib/directory";

describe("the directory itself", () => {
  it("holds the team the brief describes", () => {
    expect(EMPLOYEES).toHaveLength(20);
    expect(MANAGERS).toHaveLength(2);
    expect(PEOPLE).toHaveLength(22);
  });

  it("gives everyone a distinct id", () => {
    const ids = new Set(PEOPLE.map((person) => person.id));
    expect(ids.size).toBe(PEOPLE.length);
  });

  it("uses well-formed uuids, because the database column is a uuid", () => {
    const uuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    for (const person of PEOPLE) {
      expect(person.id, person.name).toMatch(uuid);
    }
  });

  it("points every employee at a manager who exists and is a manager", () => {
    for (const employee of EMPLOYEES) {
      expect(employee.managerId, employee.name).not.toBeNull();
      const manager = findPerson(employee.managerId);
      expect(manager, employee.name).not.toBeNull();
      expect(manager!.isManager, employee.name).toBe(true);
    }
  });

  it("leaves managers without a manager of their own", () => {
    for (const manager of MANAGERS) {
      expect(manager.managerId).toBeNull();
    }
  });

  it("splits the team evenly between the two managers", () => {
    for (const manager of MANAGERS) {
      expect(reportsOf(manager.id)).toHaveLength(10);
    }
  });
});

describe("findPerson", () => {
  it("finds someone by id", () => {
    const first = PEOPLE[0];
    expect(findPerson(first.id)).toEqual(first);
  });

  it("returns null rather than throwing for an unknown id", () => {
    expect(findPerson("00000000-0000-4000-8000-000000000000")).toBeNull();
  });

  it("returns null for null and undefined, so callers can pass a cookie straight in", () => {
    expect(findPerson(null)).toBeNull();
    expect(findPerson(undefined)).toBeNull();
    expect(findPerson("")).toBeNull();
  });
});

describe("reportsOf", () => {
  it("returns nobody for a person who is not a manager", () => {
    expect(reportsOf(EMPLOYEES[0].id)).toEqual([]);
  });

  it("returns nobody for an id that is not in the directory", () => {
    expect(reportsOf("00000000-0000-4000-8000-000000000000")).toEqual([]);
  });
});

describe("canReview", () => {
  const priya = MANAGERS[0];
  const daniel = MANAGERS[1];
  const priyasReport = reportsOf(priya.id)[0];
  const danielsReport = reportsOf(daniel.id)[0];

  it("lets a manager review their own report", () => {
    expect(canReview(priya.id, priyasReport.id)).toBe(true);
  });

  it("stops a manager reviewing another manager's report", () => {
    // The case that matters: the dropdown would never offer this, but the
    // employee id arrives in a request body.
    expect(canReview(priya.id, danielsReport.id)).toBe(false);
    expect(canReview(daniel.id, priyasReport.id)).toBe(false);
  });

  it("stops an employee reviewing anybody", () => {
    expect(canReview(priyasReport.id, danielsReport.id)).toBe(false);
  });

  it("stops anyone reviewing a manager", () => {
    expect(canReview(priya.id, daniel.id)).toBe(false);
  });

  it("stops a manager reviewing themselves", () => {
    expect(canReview(priya.id, priya.id)).toBe(false);
  });

  it("rejects an employee id that is not in the directory", () => {
    expect(canReview(priya.id, "00000000-0000-4000-8000-000000000000")).toBe(
      false,
    );
  });
});
