import { notFound } from "next/navigation";
import { AppShell } from "@/components/shell/app-shell";
import { db } from "@/db";
import { requireUser } from "@/server/auth/current-user";
import { listOrganizations } from "@/server/services/organizations";
import { getAsOfDateFor } from "@/server/settings";

export default async function BrokerLayout({ children, modal }: LayoutProps<"/broker">) {
  const user = await requireUser("broker");
  const [organizations, asOf] = await Promise.all([listOrganizations(db, user), getAsOfDateFor(user)]);
  // The session was checked against the membership table, so the current organization is in the list.
  const current = organizations.find((o) => o.id === user.organizationId);
  if (!current) notFound();
  return (
    <AppShell navKey="broker" orgName={current.name} organizations={{ list: organizations, currentId: current.id }} roleLabel="Broker" user={user} asOf={asOf}>
      {children}
      {modal}
    </AppShell>
  );
}
