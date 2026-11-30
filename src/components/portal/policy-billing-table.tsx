import Link from "next/link";
import { BalanceBadge, PolicyStatusBadge } from "@/components/policy/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate } from "@/domain/dates";
import type { PolicyView } from "@/server/services/policy-view";

/** One row per policy; a row opens that policy's billing page. */
export function PolicyBillingTable({ policies, billingHref, replace }: { policies: PolicyView[]; billingHref: string; replace?: boolean }) {
  return (
    <div className="rounded-2xl bg-card p-2">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Policy</TableHead>
            <TableHead>Term</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Balance</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {policies.map((p) => (
            <TableRow key={p.snapshot.id} className="relative">
              <TableCell className="font-medium">
                <Link href={`${billingHref}/${p.snapshot.id}`} replace={replace} className="after:absolute after:inset-0">
                  {p.policyNumber}
                </Link>
              </TableCell>
              <TableCell className="text-muted-foreground">
                {formatDate(p.snapshot.startOn)} → {formatDate(p.snapshot.endOn)}
              </TableCell>
              <TableCell>
                <PolicyStatusBadge status={p.snapshot.status} />
              </TableCell>
              <TableCell className="text-right">
                <BalanceBadge balance={p.balance} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
