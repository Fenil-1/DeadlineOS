export type DeadlineState = "finished" | "remaining" | "unknown";

export function deadlineState(dueAt: Date | null, now = new Date()): DeadlineState {
  if (!dueAt) return "unknown";
  return dueAt.getTime() < now.getTime() ? "finished" : "remaining";
}
