import Link from "next/link";
import { formatDate } from "@/domain/dates";
import { cn } from "@/lib/utils";
import type { PolicyView } from "@/server/services/policy-view";

/** Only shown when the business has more than one policy. */
export function PolicySwitcher({ policies, currentId, basePath, replace }: { policies: PolicyView[]; currentId: string; basePath: string; replace?: boolean }) {
  if (policies.length < 2) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {policies.map((p) => (
        <Link
          key={p.snapshot.id}
          href={`${basePath}?policy=${p.snapshot.id}`}
          replace={replace}
          className={cn("rounded-full border px-3 py-1.5 text-sm", p.snapshot.id === currentId ? "border-primary/40 bg-primary/5 text-foreground" : "text-muted-foreground hover:text-foreground")}
        >
          {p.policyNumber} · {formatDate(p.snapshot.startOn)}
          {p.snapshot.status === "cancelled" && " · Cancelled"}
        </Link>
      ))}
    </div>
  );
}
