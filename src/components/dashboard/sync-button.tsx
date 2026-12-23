"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";

/** Starts a sync and polls until it finishes, then re-renders the server data. */
export function SyncButton({ initiallySyncing }: { initiallySyncing: boolean }) {
  const router = useRouter();
  const [syncing, setSyncing] = useState(initiallySyncing);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!syncing) return;
    const timer = setInterval(async () => {
      try {
        const response = await fetch("/api/gmail/status", { cache: "no-store" });
        if (!response.ok) throw new Error();
        const status = await response.json();
        router.refresh();
        if (!status.syncing) {
          setSyncing(false);
          setError(status.lastSyncError);
        }
      } catch {
        setSyncing(false);
        setError("Lost contact with the server.");
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [syncing, router]);

  const start = useCallback(async () => {
    setError(null);
    setSyncing(true);
    const response = await fetch("/api/gmail/sync", { method: "POST" }).catch(() => null);
    if (response?.ok) return;
    const body = await response?.json().catch(() => null);
    if (body?.error?.code === "sync_in_progress") return; // keep polling the running one
    setSyncing(false);
    setError(body?.error?.message ?? "Could not start synchronisation.");
  }, []);

  return (
    <div className="flex flex-col items-end gap-1">
      <Button onClick={start} disabled={syncing}>
        <RefreshCw className={cn("size-4", syncing && "animate-spin")} aria-hidden />
        {syncing ? "Syncing…" : "Sync Now"}
      </Button>
      <p role="alert" className="max-w-xs text-right text-sm text-red-700">
        {error}
      </p>
    </div>
  );
}
