import type { Metadata } from "next";
import { PageTitle } from "@/components/page-title";
import { db } from "@/db";
import { requireUser } from "@/server/auth/current-user";
import { listCustomers } from "@/server/services/customers";
import { getAsOfDate } from "@/server/settings";
import { IssueForm } from "./issue-form";

export const metadata: Metadata = { title: "New policy" };

export default async function NewPolicyPage({ searchParams }: PageProps<"/broker/policies/new">) {
  const user = await requireUser("broker");
  const [customers, asOf, params] = await Promise.all([listCustomers(db, user), getAsOfDate(), searchParams]);
  const preselected = typeof params.customerId === "string" ? params.customerId : undefined;

  return (
    <>
      <PageTitle lead="Issue a" highlight="policy." description="Commercial General Liability, with optional add-ons. Premiums are calculated by the day." />
      <IssueForm
        customers={customers.map((c) => ({ id: c.id, businessName: c.businessName }))}
        defaultCustomerId={customers.some((c) => c.id === preselected) ? preselected : undefined}
        asOf={asOf.date}
      />
    </>
  );
}
