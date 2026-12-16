import { cookies } from "next/headers";
import { findPerson } from "./directory";
import { makeToken, readToken } from "./sessionToken";
import type { Person } from "./types";

/**
 * The session, as the app sees it.
 *
 * The signing itself lives in sessionToken.ts so it can be tested without a
 * request context; this file is the thin layer that knows about cookies and
 * about who the person is.
 */

const COOKIE_NAME = "crystal_session";
const SESSION_MAX_AGE = 60 * 60 * 12; // 12 hours

function secret(): string {
  const value = process.env.SESSION_SECRET;
  if (!value) {
    throw new Error(
      "SESSION_SECRET is not set. Copy .env.example to .env and fill it in.",
    );
  }
  return value;
}

export function makeSessionValue(personId: string): string {
  return makeToken(personId, secret());
}

export function readSessionValue(value: string | undefined): string | null {
  return readToken(value, secret());
}

export const sessionCookie = {
  name: COOKIE_NAME,
  options: {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  },
};

/** The signed-in person, or null. Safe to call from any server component. */
export async function currentPerson(): Promise<Person | null> {
  const store = await cookies();
  const personId = readSessionValue(store.get(COOKIE_NAME)?.value);
  return findPerson(personId);
}

/**
 * Pages call `currentPerson` and redirect; route handlers call `requirePerson`
 * and turn this into a 401, because a JSON client has nowhere to redirect to.
 */
export class NotSignedIn extends Error {
  constructor() {
    super("Not signed in");
    this.name = "NotSignedIn";
  }
}

export async function requirePerson(): Promise<Person> {
  const person = await currentPerson();
  if (!person) throw new NotSignedIn();
  return person;
}
