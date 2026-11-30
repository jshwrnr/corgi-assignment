import { ShieldCheck } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Money } from "@/components/money";
import { cn } from "@/lib/utils";
import { PageTitle } from "@/components/page-title";
import type { CustomerPortal } from "@/server/services/portal";
import type { PolicyView } from "@/server/services/policy-view";
import { CheckoutReturn } from "@/components/payments/checkout-return";
import { PaymentsList } from "@/components/payments/payments-list";
import { AmountDueCard } from "./amount-due-card";
import { BillingBreadcrumb } from "./billing-breadcrumb";
import { CoverageOverview } from "./coverage-overview";
import { EndorsementFeed } from "./endorsement-feed";
import { pickPolicy } from "./pick-policy";
import { PolicyBillingTable } from "./policy-billing-table";
import { PolicySwitcher } from "./policy-switcher";
import { Statement } from "./statement";

/** Page bodies shared by the policyholder portal and the broker's read-only "View as customer". */
interface Props {
  portal: CustomerPortal;
  policyParam: string | string[] | undefined;
  basePath: string;
  readOnly?: boolean;
  /** Inside the "View as customer" modal: links replace history so closing the modal goes straight back. */
  replaceNav?: boolean;
}

function NoPolicy() {
  return (
    <EmptyState
      icon={ShieldCheck}
      title="Let's get you covered."
      description="Once your broker issues a policy it appears here, with your coverage, limits and dates."
    />
  );
}

export function CoverageBody({ portal, policyParam, basePath, readOnly, replaceNav }: Props) {
  const view = pickPolicy(portal, policyParam);
  return (
    <>
      <PageTitle title="Coverage" description={portal.customer.businessName} />
      {!view ? (
        <NoPolicy />
      ) : (
        <>
          <PolicySwitcher policies={portal.policies} currentId={view.snapshot.id} basePath={`${basePath}/coverage`} replace={replaceNav} />
          <CoverageOverview view={view} />
          <AmountDueCard view={view} readOnly={readOnly} compact billingHref={`${basePath}/billing/${view.snapshot.id}`} replaceNav={replaceNav} />
        </>
      )}
    </>
  );
}

const BILLING_DESCRIPTION = "Every charge, payment and refund, with the math behind it.";

/** Sum of what's owed across all the customer's policies, shown above the policies table. */
function TotalDue({ policies }: { policies: PolicyView[] }) {
  const dueCents = policies.reduce((sum, p) => sum + p.balance.amountDueCents, 0);
  const owing = policies.filter((p) => p.balance.amountDueCents > 0).length;
  const creditCents = policies.reduce((sum, p) => sum + p.balance.creditCents, 0);
  return (
    <section className="rounded-2xl bg-card p-6">
      <p className="text-sm text-muted-foreground">{dueCents > 0 ? "Total due" : "You're all paid up"}</p>
      <p className={cn("font-heading text-4xl font-medium", dueCents > 0 && "text-primary")}>
        <Money cents={dueCents} />
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        {dueCents > 0 ? `Across ${owing} of your ${policies.length} policies. Open a policy to see why and pay it.` : `Nothing owed on any of your ${policies.length} policies.`}
        {creditCents > 0 && (
          <>
            {" "}
            You also have <Money cents={creditCents} /> in credit, kept on the policy it came from.
          </>
        )}
      </p>
    </section>
  );
}

/**
 * Billing home when the business has several policies: the total owed, then one row per policy.
 * With a single policy the route goes straight to that policy's page instead (see `billingHomeRedirect`).
 */
export function BillingListBody({ portal, basePath, readOnly, replaceNav }: Omit<Props, "policyParam">) {
  const anyConfirming = portal.policies.some((p) => p.payments.some((x) => x.status === "pending" || x.status === "processing"));
  return (
    <>
      <PageTitle title="Billing" description={BILLING_DESCRIPTION} />
      {portal.policies.length === 0 ? (
        <NoPolicy />
      ) : (
        <>
          {/* Stripe Checkout pages opened before billing moved per policy still return here. */}
          {!readOnly && <CheckoutReturn waiting={anyConfirming} />}
          <TotalDue policies={portal.policies} />
          <PolicyBillingTable policies={portal.policies} billingHref={`${basePath}/billing`} replace={replaceNav} />
        </>
      )}
    </>
  );
}

/**
 * One policy's billing: amount due, statement and payments. With several policies it's a sub-page of the list:
 * titled by policy number with a "Billing › policy" breadcrumb (in the portal header; inline in "View as customer",
 * which has no header). With one policy it *is* Billing, so no breadcrumb.
 */
export function BillingPolicyBody({
  view,
  policyCount,
  basePath,
  readOnly,
  replaceNav,
  inlineBreadcrumb,
}: Omit<Props, "policyParam" | "portal"> & { view: PolicyView; policyCount: number; inlineBreadcrumb?: boolean }) {
  const isSubPage = policyCount > 1;
  return (
    <>
      {isSubPage && inlineBreadcrumb && <BillingBreadcrumb billingHref={`${basePath}/billing`} policyNumber={view.policyNumber} replace={replaceNav} />}
      <PageTitle title={isSubPage ? view.policyNumber : "Billing"} description={isSubPage ? BILLING_DESCRIPTION : `Policy ${view.policyNumber}. ${BILLING_DESCRIPTION}`} />
      {!readOnly && <CheckoutReturn waiting={view.payments.some((p) => p.status === "pending" || p.status === "processing")} />}
      <AmountDueCard view={view} readOnly={readOnly} />
      <Statement view={view} />
      <PaymentsList payments={view.payments} />
    </>
  );
}

export function EndorsementsBody({ portal, policyParam, basePath, replaceNav }: Props) {
  const view = pickPolicy(portal, policyParam);
  return (
    <>
      <PageTitle title="Endorsements" description="Changes to your policy during its term, and what each one cost." />
      {!view ? (
        <NoPolicy />
      ) : (
        <>
          <PolicySwitcher policies={portal.policies} currentId={view.snapshot.id} basePath={`${basePath}/endorsements`} replace={replaceNav} />
          <EndorsementFeed view={view} />
        </>
      )}
    </>
  );
}
