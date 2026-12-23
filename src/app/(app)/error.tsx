"use client";

import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/primitives";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <Card role="alert">
      <EmptyState title="This page could not be loaded">
        <p className="mb-4">Check that the server and database are running, then try again.</p>
        <Button onClick={reset}>Try again</Button>
      </EmptyState>
    </Card>
  );
}
