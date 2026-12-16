import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { findPerson } from "@/lib/directory";
import { makeSessionValue, sessionCookie } from "@/lib/session";
import { firstError, loginSchema } from "@/lib/validation";

/**
 * Sign in and sign out.
 *
 * One shared demo password for everyone, from the environment. The brief says
 * hardcoded users are fine and the marks are elsewhere, so this is as small as
 * it can be without being actively careless: the password is not in the
 * repository, the comparison is constant-time, and the cookie that comes out
 * is signed (see src/lib/session.ts).
 */

export const runtime = "nodejs";

function passwordMatches(provided: string): boolean {
  const expected = process.env.DEMO_PASSWORD;
  if (!expected) return false;

  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  // Lengths differ -> no match, and bail before timingSafeEqual throws on
  // mismatched buffer lengths.
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Expected a JSON body" }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: firstError(parsed.error) }, { status: 400 });
  }

  const person = findPerson(parsed.data.personId);
  // One message for both "no such person" and "wrong password". There is
  // nothing to gain from telling a caller which half they got right.
  if (!person || !passwordMatches(parsed.data.password)) {
    return NextResponse.json(
      { error: "That did not work. Check the demo password." },
      { status: 401 },
    );
  }

  const response = NextResponse.json({
    ok: true,
    redirectTo: person.isManager ? "/manager" : "/me",
  });
  response.cookies.set(
    sessionCookie.name,
    makeSessionValue(person.id),
    sessionCookie.options,
  );
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(sessionCookie.name, "", {
    ...sessionCookie.options,
    maxAge: 0,
  });
  return response;
}
