export class HistoryExpiredError extends Error {
  constructor() {
    super("Gmail history cursor has expired");
    this.name = "HistoryExpiredError";
  }
}

/** The refresh token was revoked or expired; the user has to reconnect. */
export function isAuthRevoked(error: unknown): boolean {
  const e = error as { message?: string; response?: { status?: number; data?: { error?: unknown } } };
  return (
    e?.response?.data?.error === "invalid_grant" ||
    /invalid_grant/.test(e?.message ?? "") ||
    e?.response?.status === 401
  );
}
