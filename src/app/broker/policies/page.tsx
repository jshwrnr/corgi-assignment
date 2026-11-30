import { Plus, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { PageTitle } from "@/components/page-title";
import { BalanceBadge, PolicyStatusBadge } from "@/components/policy/status-badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { db } from "@/db";
import { formatDate } from "@/domain/dates";
import { requireUser } from "@/server/auth/current-user";
import { listPolicies } from "@/server/services/policies";
import { TableCard } from "@/components/table-card";

export const metadata: Metadata = { title: "Policies" };

export default async function PoliciesPage() {
  const user = await requireUser("broker");
  const rows = await listPolicies(db, user);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageTitle title="Policies" description="Every policy you've issued, with what's owed on each." />
        <Button asChild>
          <Link href="/broker/policies/new">
            <Plus /> New policy
          </Link>
        </Button>
      </div>
      {rows.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="No policies yet."
          description="Issue a policy for a customer and it'll show up here, with its coverage, charges and history."
        />
      ) : (
        <TableCard>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Policy</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Term</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Balance</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((p) => (
                <TableRow key={p.id} className="relative">
                  <TableCell className="font-medium">
                    <Link href={`/broker/policies/${p.id}`} className="after:absolute after:inset-0">
                      {p.policyNumber}
                    </Link>
                  </TableCell>
                  <TableCell>{p.businessName}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatDate(p.startOn)} → {formatDate(p.endOn)}
                  </TableCell>
                  <TableCell>
                    <PolicyStatusBadge status={p.status} />
                  </TableCell>
                  <TableCell className="text-right">
                    <BalanceBadge balance={p.balance} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableCard>
      )}
    </>
  );
}
