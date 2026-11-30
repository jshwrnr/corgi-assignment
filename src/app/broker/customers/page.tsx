import { Users } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/empty-state";
import { PageTitle } from "@/components/page-title";
import { db } from "@/db";
import { requireUser } from "@/server/auth/current-user";
import { listCustomers } from "@/server/services/customers";
import { AddCustomerDialog } from "./add-customer-dialog";
import { CustomersTable } from "./customers-table";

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
        <CustomersTable customers={rows} />
      )}
    </>
  );
}
