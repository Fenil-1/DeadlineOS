"use client";

import { CalendarClock, Inbox, LayoutDashboard, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils/cn";

const items = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/deadlines", label: "Deadlines", icon: CalendarClock },
  { href: "/inbox", label: "Inbox", icon: Inbox },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function Nav({ variant }: { variant: "sidebar" | "bottom" }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className={variant === "sidebar" ? "space-y-1" : "grid grid-cols-4"}>
      {items.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center text-muted transition-colors hover:text-ink",
              variant === "sidebar"
                ? "gap-3 rounded-lg px-3 py-2 text-sm font-medium"
                : "min-h-14 flex-col justify-center gap-1 text-xs",
              active && (variant === "sidebar" ? "bg-accent-soft text-accent" : "text-accent"),
            )}
          >
            <Icon className="size-5" aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
