import { cn } from "@/lib/utils/cn";
import type { AccountStatus } from "@/services/gmail-sync/account";

export function StatusBadge({ status }: { status: AccountStatus }) {
  const [label, tone] = !status.connected
    ? ["Not connected", "bg-zinc-100 text-zinc-700"]
    : status.syncing
      ? ["Syncing", "bg-accent-soft text-accent"]
      : status.syncStatus === "REAUTH_REQUIRED"
        ? ["Reconnect required", "bg-red-50 text-red-700"]
        : status.syncStatus === "ERROR"
          ? ["Sync problem", "bg-amber-50 text-amber-800"]
          : ["Connected", "bg-emerald-50 text-emerald-700"];
  return <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", tone)}>{label}</span>;
}
