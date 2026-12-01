import { notFound } from "next/navigation";
import { AppShell } from "@/components/shell/app-shell";
import { db } from "@/db";
import { requireUser } from "@/server/auth/current-user";
import { listOrganizations } from "@/server/services/organizations";
import { getAsOfDateFor } from "@/server/settings";

export default async function PortalLayout({ children, crumbs }: LayoutProps<"/portal">) {
  const user = await requireUser("owner");
  const [businesses, asOf] = await Promise.all([listOrganizations(db, user), getAsOfDateFor(user)]);
  // The session was checked against the membership table, so the business being worked in is in the list.
  const current = businesses.find((b) => b.id === user.customerId);
  if (!current) notFound();
  return (
    <AppShell navKey="owner" orgName={current.name} organizations={{ list: businesses, currentId: current.id }} roleLabel="Owner" user={user} asOf={asOf} breadcrumbs={crumbs}>
      {children}
    </AppShell>
  );
}
