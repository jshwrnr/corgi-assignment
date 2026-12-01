import { ShieldCheck } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Money } from "@/components/money";
import { PageTitle } from "@/components/page-title";
import { CheckoutReturn } from "@/components/payments/checkout-return";
import { latestPayment } from "@/lib/latest-payment";
import { PaymentsList } from "@/components/payments/payments-list";
import { cn } from "@/lib/utils";
import type { CustomerPortal } from "@/server/services/portal";
import type { PolicyView } from "@/server/services/policy-view";
import { AmountDueCard } from "./amount-due-card";
import { CoverageOverview } from "./coverage-overview";
import { endorsementRows } from "./endorsement-rows";
import { EndorsementsTable } from "./endorsements-table";
import { PoliciesTable } from "./policies-table";
import { SectionBreadcrumb } from "./section-breadcrumb";
import { Statement } from "./statement";

/**
 * Page bodies shared by the policyholder portal and the broker's read-only "View as customer".
 *
 * Coverage and Billing are organised by policy: with several policies the section lists them and each has a sub-page
 * (`/coverage/[policyId]`, `/billing/[policyId]`) with a "Section › policy" breadcrumb — in the portal header, or inline
 * in "View as customer", which has no header. With one policy the section *is* that policy's page (no breadcrumb).
 * Endorsements and Documents are single tables across all policies.
 */
interface Props {
  portal: CustomerPortal;
  basePath: string;
  readOnly?: boolean;
  /** Inside the "View as customer" modal: links replace history so closing the modal goes straight back. */
  replaceNav?: boolean;
}

interface PolicyPageProps extends Omit<Props, "portal"> {
  view: PolicyView;
  policyCount: number;
  inlineBreadcrumb?: boolean;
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

/** Title (and inline breadcrumb when asked) for a policy's page in a section. */
function PolicyPageHeading({ section, view, policyCount, basePath, replaceNav, inlineBreadcrumb, description }: PolicyPageProps & { section: string; description: string }) {
  const isSubPage = policyCount > 1;
  return (
    <>
      {isSubPage && inlineBreadcrumb && (
        <SectionBreadcrumb section={section} sectionHref={`${basePath}/${section.toLowerCase()}`} policyNumber={view.policyNumber} replace={replaceNav} />
      )}
      <PageTitle title={isSubPage ? view.policyNumber : section} description={isSubPage ? description : `Policy ${view.policyNumber}. ${description}`} />
    </>
  );
}

const COVERAGE_DESCRIPTION = "What you're covered for, your limits and dates.";

/** Coverage home when the business has several policies: one row per policy with what it covers. */
export function CoverageListBody({ portal, basePath, replaceNav }: Props) {
  return (
    <>
      <PageTitle title="Coverage" description={COVERAGE_DESCRIPTION} />
      {portal.policies.length === 0 ? <NoPolicy /> : <PoliciesTable policies={portal.policies} sectionHref={`${basePath}/coverage`} show="coverage" replace={replaceNav} />}
    </>
  );
}

/** One policy's coverage: a short "what you owe" card linking to its billing (only when something is owed or credited), then term and coverages. */
export function CoveragePolicyBody(props: PolicyPageProps) {
  const { view, basePath, readOnly, replaceNav } = props;
  return (
    <>
      <PolicyPageHeading {...props} section="Coverage" description={COVERAGE_DESCRIPTION} />
      {(view.balance.amountDueCents > 0 || view.balance.creditCents > 0) && (
        <AmountDueCard view={view} readOnly={readOnly} compact billingHref={`${basePath}/billing/${view.snapshot.id}`} replaceNav={replaceNav} />
      )}
      <CoverageOverview view={view} />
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
    <section className="rounded-xl bg-card p-5 ring-1 ring-foreground/10">
      <p className="text-sm text-muted-foreground">{dueCents > 0 ? "Total due" : "You're all paid up"}</p>
      <p className={cn("text-4xl font-semibold tracking-tight", dueCents > 0 && "text-primary")}>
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

/** Billing home when the business has several policies: the total owed, then one row per policy. */
export function BillingListBody({ portal, basePath, readOnly, replaceNav }: Props) {
  const latest = latestPayment(portal.policies.flatMap((p) => p.payments));
  return (
    <>
      <PageTitle title="Billing" description={BILLING_DESCRIPTION} />
      {portal.policies.length === 0 ? (
        <NoPolicy />
      ) : (
        <>
          {/* Stripe Checkout pages opened before billing moved per policy still return here. */}
          {!readOnly && <CheckoutReturn latest={latest} />}
          <TotalDue policies={portal.policies} />
          <PoliciesTable policies={portal.policies} sectionHref={`${basePath}/billing`} show="balance" replace={replaceNav} />
        </>
      )}
    </>
  );
}

/** One policy's billing: amount due, statement and payments. */
export function BillingPolicyBody(props: PolicyPageProps) {
  const { view, readOnly } = props;
  return (
    <>
      <PolicyPageHeading {...props} section="Billing" description={BILLING_DESCRIPTION} />
      {!readOnly && <CheckoutReturn latest={latestPayment(view.payments)} />}
      <AmountDueCard view={view} readOnly={readOnly} />
      <Statement view={view} />
      <PaymentsList payments={view.payments} />
    </>
  );
}

/** Every change across all the business's policies in one table (no policy to pick first). The table shows even when empty. */
export function EndorsementsBody({ portal, basePath, replaceNav }: Props) {
  return (
    <>
      <PageTitle title="Endorsements" description="Changes to your policies during their term, and what each one cost." />
      <EndorsementsTable rows={endorsementRows(portal)} coverageHref={`${basePath}/coverage`} replaceNav={replaceNav} />
    </>
  );
}
