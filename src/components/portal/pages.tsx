import { ShieldCheck } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageTitle } from "@/components/page-title";
import type { CustomerPortal } from "@/server/services/portal";
import { CheckoutReturn } from "@/components/payments/checkout-return";
import { PaymentsList } from "@/components/payments/payments-list";
import { AmountDueCard } from "./amount-due-card";
import { CoverageOverview } from "./coverage-overview";
import { EndorsementFeed } from "./endorsement-feed";
import { pickPolicy } from "./pick-policy";
import { PolicySwitcher } from "./policy-switcher";
import { Statement } from "./statement";

/** Page bodies shared by the policyholder portal and the broker's read-only "View as customer". */
interface Props {
  portal: CustomerPortal;
  policyParam: string | string[] | undefined;
  basePath: string;
  readOnly?: boolean;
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

export function CoverageBody({ portal, policyParam, basePath, readOnly }: Props) {
  const view = pickPolicy(portal, policyParam);
  return (
    <>
      <PageTitle lead="Your" highlight="Coverage." description={portal.customer.businessName} />
      {!view ? (
        <NoPolicy />
      ) : (
        <>
          <PolicySwitcher policies={portal.policies} currentId={view.snapshot.id} basePath={`${basePath}/coverage`} />
          <CoverageOverview view={view} />
          <AmountDueCard view={view} readOnly={readOnly} compact billingHref={`${basePath}/billing?policy=${view.snapshot.id}`} />
        </>
      )}
    </>
  );
}

export function BillingBody({ portal, policyParam, basePath, readOnly }: Props) {
  const view = pickPolicy(portal, policyParam);
  return (
    <>
      <PageTitle lead="Payments &" highlight="Statement." description="Every charge, payment and refund, with the math behind it." />
      {!view ? (
        <NoPolicy />
      ) : (
        <>
          {!readOnly && <CheckoutReturn waiting={view.payments.some((p) => p.status === "pending" || p.status === "processing")} />}
          <PolicySwitcher policies={portal.policies} currentId={view.snapshot.id} basePath={`${basePath}/billing`} />
          <AmountDueCard view={view} readOnly={readOnly} />
          <Statement view={view} />
          <PaymentsList payments={view.payments} />
        </>
      )}
    </>
  );
}

export function EndorsementsBody({ portal, policyParam, basePath }: Props) {
  const view = pickPolicy(portal, policyParam);
  return (
    <>
      <PageTitle lead="Your" highlight="Coverage changes." description="Changes to your policy during its term, and what each one cost." />
      {!view ? (
        <NoPolicy />
      ) : (
        <>
          <PolicySwitcher policies={portal.policies} currentId={view.snapshot.id} basePath={`${basePath}/endorsements`} />
          <EndorsementFeed view={view} />
        </>
      )}
    </>
  );
}
