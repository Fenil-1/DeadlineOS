/** Gmail quota units per method: https://developers.google.com/workspace/gmail/api/reference/quota */
export const COST = { getProfile: 1, history: 2, list: 5, getMinimal: 20, getFull: 60, attachment: 20 } as const;

// Google allows 6,000 units per user per minute. The headroom covers bursts and other processes.
const UNITS_PER_MINUTE = 4_800;

/** Spaces requests out so the average spend stays within the budget. */
export function createRateLimiter(
  unitsPerMinute = UNITS_PER_MINUTE,
  now: () => number = Date.now,
  sleep: (ms: number) => Promise<unknown> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
) {
  let nextFreeAt = 0;
  return async function take(units: number): Promise<void> {
    const start = Math.max(now(), nextFreeAt);
    nextFreeAt = start + (units / unitsPerMinute) * 60_000;
    const wait = start - now();
    if (wait > 0) await sleep(wait);
  };
}

export const takeQuota = createRateLimiter();
