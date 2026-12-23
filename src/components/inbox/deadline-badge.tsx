import { LocalTime } from "@/components/ui/local-time";
import { cn } from "@/lib/utils/cn";
import { deadlineState } from "@/services/deadlines/status";

const STYLES = {
  finished: { label: "Deadline finished", tone: "bg-red-50 text-red-800 border-red-300" },
  remaining: { label: "Deadline remaining", tone: "bg-emerald-50 text-emerald-800 border-emerald-300" },
  unknown: { label: "Date not found", tone: "bg-zinc-100 text-zinc-700 border-zinc-300" },
};

/** Always carries words as well as colour. */
export function DeadlineBadge({ dueAt }: { dueAt: Date | null }) {
  const { label, tone } = STYLES[deadlineState(dueAt)];
  return (
    <span className={cn("inline-block rounded-md border px-2 py-0.5 text-xs font-medium", tone)}>
      {label}
      {dueAt && (
        <>
          {" · "}
          <LocalTime iso={dueAt.toISOString()} />
        </>
      )}
    </span>
  );
}
