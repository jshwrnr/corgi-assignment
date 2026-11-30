import { AppShell } from "@/components/shell/app-shell";
import { BROKERAGE_NAME } from "@/lib/demo-accounts";
import { requireUser } from "@/server/auth/current-user";
import { getAsOfDate } from "@/server/settings";

export default async function BrokerLayout({ children, modal }: LayoutProps<"/broker">) {
  const user = await requireUser("broker");
  const asOf = await getAsOfDate();
  return (
    <AppShell navKey="broker" orgName={BROKERAGE_NAME} roleLabel="Broker" user={user} asOf={asOf}>
      {children}
      {modal}
    </AppShell>
  );
}
