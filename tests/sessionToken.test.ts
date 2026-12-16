import { describe, expect, it } from "vitest";
import { makeToken, readToken, signPersonId } from "@/lib/sessionToken";

const SECRET = "a-test-secret-that-is-long-enough";
const OTHER_SECRET = "a-different-secret-entirely-here";
const PERSON = "22222222-2222-4222-8222-000000000001";
const COLLEAGUE = "22222222-2222-4222-8222-000000000002";

describe("signPersonId", () => {
  it("is deterministic for the same input", () => {
    expect(signPersonId(PERSON, SECRET)).toBe(signPersonId(PERSON, SECRET));
  });

  it("differs for a different person", () => {
    expect(signPersonId(PERSON, SECRET)).not.toBe(
      signPersonId(COLLEAGUE, SECRET),
    );
  });

  it("differs for a different secret", () => {
    expect(signPersonId(PERSON, SECRET)).not.toBe(
      signPersonId(PERSON, OTHER_SECRET),
    );
  });

  it("produces a url-safe signature, since it goes in a cookie", () => {
    expect(signPersonId(PERSON, SECRET)).toMatch(/^[A-Za-z0-9_-]+$/);
  });
});

describe("makeToken / readToken", () => {
  it("round-trips", () => {
    expect(readToken(makeToken(PERSON, SECRET), SECRET)).toBe(PERSON);
  });

  it("rejects a token whose person id has been swapped", () => {
    // The attack this exists to stop: edit the cookie to a colleague's id and
    // read their performance reviews.
    const token = makeToken(PERSON, SECRET);
    const signature = token.slice(token.lastIndexOf(".") + 1);
    expect(readToken(`${COLLEAGUE}.${signature}`, SECRET)).toBeNull();
  });

  it("rejects a token with a mangled signature", () => {
    const token = makeToken(PERSON, SECRET);
    expect(readToken(`${token}x`, SECRET)).toBeNull();
    expect(readToken(token.slice(0, -1), SECRET)).toBeNull();
  });

  it("rejects a token signed with a different secret", () => {
    expect(readToken(makeToken(PERSON, OTHER_SECRET), SECRET)).toBeNull();
  });

  it("rejects an unsigned bare id", () => {
    expect(readToken(PERSON, SECRET)).toBeNull();
  });

  it("rejects empty and missing values", () => {
    expect(readToken("", SECRET)).toBeNull();
    expect(readToken(undefined, SECRET)).toBeNull();
    expect(readToken(null, SECRET)).toBeNull();
  });

  it("rejects malformed shapes without throwing", () => {
    expect(readToken(".", SECRET)).toBeNull();
    expect(readToken(".signature", SECRET)).toBeNull();
    expect(readToken(`${PERSON}.`, SECRET)).toBeNull();
    expect(readToken("...", SECRET)).toBeNull();
  });

  it("splits on the last dot, so an id containing dots still verifies", () => {
    const dotted = "person.with.dots";
    expect(readToken(makeToken(dotted, SECRET), SECRET)).toBe(dotted);
  });
});
