import Link from "next/link";

/**
 * A policy number that opens the policy's Coverage page. Sits above a table row's full-row button
 * (`relative z-10`), so clicking the number goes to the policy and the rest of the row opens the row.
 */
export function PolicyLink({ coverageHref, policyId, policyNumber, replace }: { coverageHref: string; policyId: string; policyNumber: string; replace?: boolean }) {
  return (
    <Link href={`${coverageHref}/${policyId}`} replace={replace} className="relative z-10 underline-offset-4 hover:text-foreground hover:underline">
      {policyNumber}
    </Link>
  );
}
