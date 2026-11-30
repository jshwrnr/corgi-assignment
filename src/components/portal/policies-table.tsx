import Link from "next/link";
import { BalanceBadge, PolicyStatusBadge } from "@/components/policy/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { COVERAGES } from "@/domain/catalog";
import { formatDate } from "@/domain/dates";
import type { PolicyView } from "@/server/services/policy-view";
import { TableCard } from "@/components/table-card";

const coverageNames = (p: PolicyView) =>
  p.snapshot.lines
    .filter((l) => l.status !== "voided")
    .map((l) => COVERAGES[l.coverageCode].name)
    .join(", ");

/**
 * One row per policy; a row opens that policy's page in the section (`${sectionHref}/[policyId]`).
 * Coverage lists what each policy covers; Billing lists what's owed on it.
 */
export function PoliciesTable({ policies, sectionHref, show, replace }: { policies: PolicyView[]; sectionHref: string; show: "coverage" | "balance"; replace?: boolean }) {
  return (
    <TableCard>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Policy</TableHead>
            <TableHead>Term</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className={show === "balance" ? "text-right" : undefined}>{show === "balance" ? "Balance" : "Covers"}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {policies.map((p) => (
            <TableRow key={p.snapshot.id} className="relative">
              <TableCell className="font-medium">
                <Link href={`${sectionHref}/${p.snapshot.id}`} replace={replace} className="after:absolute after:inset-0">
                  {p.policyNumber}
                </Link>
              </TableCell>
              <TableCell className="text-muted-foreground">
                {formatDate(p.snapshot.startOn)} → {formatDate(p.snapshot.endOn)}
              </TableCell>
              <TableCell>
                <PolicyStatusBadge status={p.snapshot.status} />
              </TableCell>
              {show === "balance" ? (
                <TableCell className="text-right">
                  <BalanceBadge balance={p.balance} />
                </TableCell>
              ) : (
                <TableCell className="max-w-64 truncate text-muted-foreground">{coverageNames(p)}</TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableCard>
  );
}
