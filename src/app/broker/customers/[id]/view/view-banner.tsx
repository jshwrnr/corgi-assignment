"use client";

import { Eye, X } from "lucide-react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";

/** Sticky reminder that the broker is looking at the customer's screens, read-only. */
export function ViewBanner({ businessName, contactName, exitHrefs }: { businessName: string; contactName: string; exitHrefs: { default: string; byPolicy: Record<string, string> } }) {
  const routeParams = useParams<{ policyId?: string }>();
  const policy = useSearchParams().get("policy") ?? routeParams.policyId ?? null;
  const exit = (policy && exitHrefs.byPolicy[policy]) || exitHrefs.default;
  return (
    <div className="sticky top-2 z-10 max-sm:static flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-foreground px-5 py-3 text-sm text-background shadow-lg">
      <p className="flex items-center gap-2">
        <Eye className="size-4" />
        <span>
          Viewing as <span className="font-medium">{businessName}</span> — read-only. These are {contactName}'s screens.
        </span>
      </p>
      <Button asChild size="sm" variant="secondary">
        <Link href={exit}>
          <X /> Exit
        </Link>
      </Button>
    </div>
  );
}
