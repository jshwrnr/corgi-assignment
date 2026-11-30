import { Plus, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { PageTitle } from "@/components/page-title";
import { Button } from "@/components/ui/button";
import { db } from "@/db";
import { requireUser } from "@/server/auth/current-user";
import { listPolicies } from "@/server/services/policies";
import { PoliciesTable } from "./policies-table";

export const metadata: Metadata = { title: "Policies" };

export default async function PoliciesPage() {
  const user = await requireUser("broker");
  const rows = await listPolicies(db, user);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageTitle title="Policies" description="Every policy you've issued, with what's owed on each." />
        <Button variant="white" asChild>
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
        <PoliciesTable policies={rows} />
      )}
    </>
  );
}
