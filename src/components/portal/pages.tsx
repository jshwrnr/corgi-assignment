import { ShieldCheck } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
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

/** Billing home: one row per policy with what's owed on it. */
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
          <PolicyBillingTable policies={portal.policies} billingHref={`${basePath}/billing`} replace={replaceNav} />
        </>
      )}
    </>
  );
}

/**
 * One policy's billing: amount due, statement and payments. The policyholder portal shows the
 * "Billing › policy" breadcrumb in its header; "View as customer" has no header, so it shows it here (`inlineBreadcrumb`).
 */
export function BillingPolicyBody({ view, basePath, readOnly, replaceNav, inlineBreadcrumb }: Omit<Props, "policyParam" | "portal"> & { view: PolicyView; inlineBreadcrumb?: boolean }) {
  return (
    <>
      {inlineBreadcrumb && <BillingBreadcrumb billingHref={`${basePath}/billing`} policyNumber={view.policyNumber} replace={replaceNav} />}
      <PageTitle title={view.policyNumber} description={BILLING_DESCRIPTION} />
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
