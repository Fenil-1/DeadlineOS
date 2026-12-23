type Fields = Record<string, unknown>;

function write(level: "info" | "warn" | "error", event: string, fields: Fields = {}) {
  const line = JSON.stringify({ time: new Date().toISOString(), level, event, ...fields });
  (level === "error" ? process.stderr : process.stdout).write(line + "\n");
}

export const logger = {
  info: (event: string, fields?: Fields) => write("info", event, fields),
  warn: (event: string, fields?: Fields) => write("warn", event, fields),
  error: (event: string, fields?: Fields) => write("error", event, fields),
};

/** Only the message and status: Google error objects carry request headers with tokens. */
export function describeError(error: unknown): { message: string; status?: number } {
  const e = error as { message?: unknown; status?: unknown; response?: { status?: unknown } };
  const status = Number(e?.response?.status ?? e?.status) || undefined;
  return { message: String(e?.message ?? error).slice(0, 500), status };
}
