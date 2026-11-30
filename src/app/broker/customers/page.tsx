import { Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { PageTitle } from "@/components/page-title";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { db } from "@/db";
import { requireUser } from "@/server/auth/current-user";
import { listCustomers } from "@/server/services/customers";
import { AddCustomerDialog } from "./add-customer-dialog";
import { TableCard } from "@/components/table-card";

export const metadata: Metadata = { title: "Customers" };

export default async function CustomersPage() {
  const user = await requireUser("broker");
  const rows = await listCustomers(db, user);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageTitle title="Customers" description="The businesses you insure." />
        <AddCustomerDialog />
      </div>
      {rows.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No customers yet."
          description="Add a business you insure and we'll create their login so they can see their coverage and pay."
        />
      ) : (
        <TableCard>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Business</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead className="text-right">Policies</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">{c.businessName}</TableCell>
                  <TableCell>
                    <p>{c.contactName}</p>
                    <p className="text-xs text-muted-foreground">{c.email}</p>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{c.policyCount}</TableCell>
                  <TableCell className="space-x-2 text-right">
                    <Button asChild variant="ghost" size="sm">
                      <Link href={`/broker/customers/${c.id}/view/coverage`}>View as customer</Link>
                    </Button>
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/broker/policies/new?customerId=${c.id}`}>Issue policy</Link>
                    </Button>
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
