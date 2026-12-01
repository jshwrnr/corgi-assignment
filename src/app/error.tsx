"use client";

import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Safety net: an unexpected error shows a calm card instead of a blank "Application error" page. "Try again" re-fetches the page. */
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="flex min-h-[60svh] items-center justify-center p-6">
      <div className="max-w-md space-y-3 rounded-xl bg-card p-8 ring-1 ring-foreground/10 text-center">
        <h1 className="page-title">
          Something went wrong
        </h1>
        <p className="text-sm text-muted-foreground">Your data is safe. Try again, and if it keeps happening, reload the page.</p>
        <Button onClick={() => retry()}>
          <RotateCcw /> Try again
        </Button>
      </div>
    </div>
  );
}
