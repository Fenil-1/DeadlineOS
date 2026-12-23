import { Mail } from "lucide-react";
import { Button } from "@/components/ui/button";

/** A real form POST so the browser follows the redirect to Google. */
export function ConnectGmail({ label = "Connect Gmail" }: { label?: string }) {
  return (
    <form action="/api/gmail/connect" method="post">
      <Button type="submit">
        <Mail className="size-4" aria-hidden />
        {label}
      </Button>
    </form>
  );
}
