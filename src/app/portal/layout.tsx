import { eq } from "drizzle-orm";
import { db } from "@/db";
import { customers } from "@/db/schema";
import { AppShell } from "@/components/shell/app-shell";
import { requireUser } from "@/server/auth/current-user";
import { getAsOfDate } from "@/server/settings";

export default async function PortalLayout({ children, crumbs }: LayoutProps<"/portal">) {
  const user = await requireUser("owner");
  const [customer] = user.customerId
    ? await db.select({ businessName: customers.businessName }).from(customers).where(eq(customers.id, user.customerId)).limit(1)
    : [];
  const asOf = await getAsOfDate();
  return (
    <AppShell navKey="owner" orgName={customer?.businessName ?? "Your business"} roleLabel="Owner" user={user} asOf={asOf} breadcrumbs={crumbs}>
      {children}
    </AppShell>
  );
}
