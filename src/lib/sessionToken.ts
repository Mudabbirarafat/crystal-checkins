import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Signing and verifying the session cookie's contents.
 *
 * Split out from session.ts, which imports `next/headers` and therefore only
 * works inside a request. This file is pure: a string and a secret in, a
 * string out. That makes the part worth testing — can a tampered cookie be
 * accepted? — testable without standing up a server.
 *
 * The brief says no auth system is needed and there is none: no users table,
 * no per-user password, no token refresh. What this adds is one property:
 * the person id in the cookie cannot be changed by whoever holds the cookie.
 * Without it, `crystal_session=<a colleague's uuid>` reads that colleague's
 * performance reviews, which is a bad failure for fifteen lines of savings.
 */

export function signPersonId(personId: string, secret: string): string {
  return createHmac("sha256", secret).update(personId).digest("base64url");
}

/** `<personId>.<signature>` */
export function makeToken(personId: string, secret: string): string {
  return `${personId}.${signPersonId(personId, secret)}`;
}

/**
 * The person id from a token, or null if the signature does not match.
 *
 * Split on the LAST dot, not the first: base64url signatures contain no dots
 * but a person id conceivably could, and splitting at the wrong end would
 * silently verify the wrong string.
 */
export function readToken(
  token: string | undefined | null,
  secret: string,
): string | null {
  if (!token) return null;

  const split = token.lastIndexOf(".");
  if (split <= 0 || split === token.length - 1) return null;

  const personId = token.slice(0, split);
  const provided = Buffer.from(token.slice(split + 1));
  const expected = Buffer.from(signPersonId(personId, secret));

  // timingSafeEqual throws on different lengths, so check first — and a
  // length mismatch is a mismatch anyway.
  if (provided.length !== expected.length) return null;
  if (!timingSafeEqual(provided, expected)) return null;

  return personId;
}
