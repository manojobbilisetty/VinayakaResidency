import "server-only";
import { timingSafeEqual } from "node:crypto";

/** Constant-time check of a resident link token. */
export function tokenMatches(given: string, expected: string): boolean {
  if (!expected || expected.length < 8) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
