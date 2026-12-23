"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function DisconnectButton() {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function disconnect() {
    setBusy(true);
    setError(null);
    const response = await fetch("/api/gmail/disconnect", { method: "POST" }).catch(() => null);
    setBusy(false);
    if (!response?.ok) return setError("Could not disconnect. Please try again.");
    setConfirming(false);
    router.replace("/settings");
    router.refresh();
  }

  return (
    <div>
      {confirming ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="w-full text-sm text-muted">
            This revokes access and stops syncing. Emails already imported stay in DeadlineOS.
          </p>
          <Button variant="danger" onClick={disconnect} disabled={busy}>
            {busy ? "Disconnecting…" : "Yes, disconnect"}
          </Button>
          <Button variant="secondary" onClick={() => setConfirming(false)} disabled={busy}>
            Cancel
          </Button>
        </div>
      ) : (
        <Button variant="danger" onClick={() => setConfirming(true)}>
          Disconnect Gmail
        </Button>
      )}
      <p role="alert" className="mt-2 text-sm text-red-700">
        {error}
      </p>
    </div>
  );
}
