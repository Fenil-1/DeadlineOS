const RATE_LIMIT_REASONS = /rateLimitExceeded|userRateLimitExceeded|quota exceeded/i;
const NETWORK_CODES = new Set(["ECONNRESET", "ETIMEDOUT", "ECONNREFUSED", "EAI_AGAIN"]);

export function isTransient(error: unknown): boolean {
  const e = error as { code?: unknown; message?: string; response?: { status?: number } };
  const status = e?.response?.status;
  if (status === 429 || (status !== undefined && status >= 500)) return true;
  if (status === 403 && RATE_LIMIT_REASONS.test(e?.message ?? "")) return true;
  return typeof e?.code === "string" && NETWORK_CODES.has(e.code);
}

/** Truncated exponential backoff. The defaults wait about two minutes in all, enough for a per-minute quota. */
export async function withRetry<T>(fn: () => Promise<T>, attempts = 8, baseDelayMs = 1000): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (error) {
      if (attempt >= attempts || !isTransient(error)) throw error;
      const delay = Math.min(baseDelayMs * 2 ** (attempt - 1), 64_000) + Math.random() * baseDelayMs;
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}
