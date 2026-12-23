"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** Formats in the viewer's time zone; the server's zone (often UTC) would be wrong. */
export function LocalTime({ iso, style = "short" }: { iso: string; style?: "short" | "full" }) {
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  const text = hydrated
    ? new Intl.DateTimeFormat(undefined, {
        dateStyle: style === "full" ? "full" : "medium",
        timeStyle: "short",
      }).format(new Date(iso))
    : "";
  return <time dateTime={iso}>{text}</time>;
}
