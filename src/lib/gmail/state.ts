import { timingSafeEqual } from "node:crypto";

export const STATE_COOKIE = "gmail_oauth_state";

export function statesMatch(a: string | undefined, b: string | null): boolean {
  if (!a || !b || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}
