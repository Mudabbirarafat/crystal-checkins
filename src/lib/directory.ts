import type { Person } from "./types";

/**
 * The hardcoded user directory.
 *
 * The brief says hardcoded users are fine and that the marks are elsewhere, so
 * there is no users table, no signup and no password hashing. Everyone signs
 * in with the one shared DEMO_PASSWORD from the environment.
 *
 * Two managers with ten reports each, rather than one manager with twenty.
 * That is closer to how a 20-person team is actually run, and it means
 * "pick an employee" has to be scoped — a manager sees their own reports and
 * nobody else's, which is a real access rule worth demonstrating rather than
 * a dropdown of the whole company.
 *
 * Ids are stable, hand-written UUIDs so the seed data, the database rows and
 * this file agree without a lookup step. They are not generated at runtime:
 * the employee_id in Supabase has to keep pointing at the same person across
 * restarts and redeploys.
 */
export const PEOPLE: Person[] = [
  // --- Managers -----------------------------------------------------------
  {
    id: "11111111-1111-4111-8111-000000000001",
    name: "Priya Raghavan",
    title: "Engineering Manager",
    managerId: null,
    isManager: true,
  },
  {
    id: "11111111-1111-4111-8111-000000000002",
    name: "Daniel Osei",
    title: "Operations Manager",
    managerId: null,
    isManager: true,
  },

  // --- Priya's reports (engineering) --------------------------------------
  {
    id: "22222222-2222-4222-8222-000000000001",
    name: "Aarav Mehta",
    title: "Software Engineer II",
    managerId: "11111111-1111-4111-8111-000000000001",
    isManager: false,
  },
  {
    id: "22222222-2222-4222-8222-000000000002",
    name: "Beatriz Carvalho",
    title: "Senior Software Engineer",
    managerId: "11111111-1111-4111-8111-000000000001",
    isManager: false,
  },
  {
    id: "22222222-2222-4222-8222-000000000003",
    name: "Chen Wei",
    title: "Software Engineer I",
    managerId: "11111111-1111-4111-8111-000000000001",
    isManager: false,
  },
  {
    id: "22222222-2222-4222-8222-000000000004",
    name: "Deepa Nair",
    title: "QA Engineer",
    managerId: "11111111-1111-4111-8111-000000000001",
    isManager: false,
  },
  {
    id: "22222222-2222-4222-8222-000000000005",
    name: "Emeka Obi",
    title: "Platform Engineer",
    managerId: "11111111-1111-4111-8111-000000000001",
    isManager: false,
  },
  {
    id: "22222222-2222-4222-8222-000000000006",
    name: "Farah Siddiqui",
    title: "Software Engineer II",
    managerId: "11111111-1111-4111-8111-000000000001",
    isManager: false,
  },
  {
    id: "22222222-2222-4222-8222-000000000007",
    name: "Gautam Pillai",
    title: "Data Engineer",
    managerId: "11111111-1111-4111-8111-000000000001",
    isManager: false,
  },
  {
    id: "22222222-2222-4222-8222-000000000008",
    name: "Hana Yildiz",
    title: "Frontend Engineer",
    managerId: "11111111-1111-4111-8111-000000000001",
    isManager: false,
  },
  {
    id: "22222222-2222-4222-8222-000000000009",
    name: "Ibrahim Konate",
    title: "Software Engineer I",
    managerId: "11111111-1111-4111-8111-000000000001",
    isManager: false,
  },
  {
    id: "22222222-2222-4222-8222-000000000010",
    name: "Jasleen Kaur",
    title: "Senior QA Engineer",
    managerId: "11111111-1111-4111-8111-000000000001",
    isManager: false,
  },

  // --- Daniel's reports (operations) --------------------------------------
  {
    id: "33333333-3333-4333-8333-000000000001",
    name: "Kavya Reddy",
    title: "Operations Analyst",
    managerId: "11111111-1111-4111-8111-000000000002",
    isManager: false,
  },
  {
    id: "33333333-3333-4333-8333-000000000002",
    name: "Lucas Moreau",
    title: "Logistics Coordinator",
    managerId: "11111111-1111-4111-8111-000000000002",
    isManager: false,
  },
  {
    id: "33333333-3333-4333-8333-000000000003",
    name: "Mariam Haddad",
    title: "Operations Analyst",
    managerId: "11111111-1111-4111-8111-000000000002",
    isManager: false,
  },
  {
    id: "33333333-3333-4333-8333-000000000004",
    name: "Nikhil Barve",
    title: "Procurement Specialist",
    managerId: "11111111-1111-4111-8111-000000000002",
    isManager: false,
  },
  {
    id: "33333333-3333-4333-8333-000000000005",
    name: "Olga Petrova",
    title: "Quality Supervisor",
    managerId: "11111111-1111-4111-8111-000000000002",
    isManager: false,
  },
  {
    id: "33333333-3333-4333-8333-000000000006",
    name: "Pedro Alvarez",
    title: "Warehouse Lead",
    managerId: "11111111-1111-4111-8111-000000000002",
    isManager: false,
  },
  {
    id: "33333333-3333-4333-8333-000000000007",
    name: "Qiang Liu",
    title: "Operations Analyst",
    managerId: "11111111-1111-4111-8111-000000000002",
    isManager: false,
  },
  {
    id: "33333333-3333-4333-8333-000000000008",
    name: "Ritika Sharma",
    title: "Customer Operations",
    managerId: "11111111-1111-4111-8111-000000000002",
    isManager: false,
  },
  {
    id: "33333333-3333-4333-8333-000000000009",
    name: "Samuel Mwangi",
    title: "Logistics Coordinator",
    managerId: "11111111-1111-4111-8111-000000000002",
    isManager: false,
  },
  {
    id: "33333333-3333-4333-8333-000000000010",
    name: "Tanvi Joshi",
    title: "Operations Analyst",
    managerId: "11111111-1111-4111-8111-000000000002",
    isManager: false,
  },
];

const BY_ID = new Map(PEOPLE.map((p) => [p.id, p]));

export function findPerson(id: string | null | undefined): Person | null {
  if (!id) return null;
  return BY_ID.get(id) ?? null;
}

/** The people a given manager is allowed to review. Empty for non-managers. */
export function reportsOf(managerId: string): Person[] {
  return PEOPLE.filter((p) => p.managerId === managerId);
}

/**
 * Whether `reviewerId` may write a review about `employeeId`.
 *
 * Checked on the server for every write, not just hidden in the UI: the
 * employee id arrives in a request body, and a dropdown that only lists your
 * own reports is a convenience, not a control.
 */
export function canReview(reviewerId: string, employeeId: string): boolean {
  const employee = findPerson(employeeId);
  return employee != null && employee.managerId === reviewerId;
}

export const MANAGERS = PEOPLE.filter((p) => p.isManager);
export const EMPLOYEES = PEOPLE.filter((p) => !p.isManager);
