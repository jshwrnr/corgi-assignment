import type { CustomerPortal } from "@/server/services/portal";
import type { PolicyEventView } from "@/server/services/policy-view";

export const ENDORSEMENT_TAGS: Record<string, string> = { endorsement_added: "Added", endorsement_corrected: "Corrected", endorsement_voided: "Removed" };

export interface EndorsementRow {
  event: PolicyEventView;
  policyId: string;
  policyNumber: string;
  /** What the change did to the balance: + charged more, − took off. */
  netCents: number;
}

type Obj = Record<string, unknown>;
const o = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});
const n = (v: unknown) => (typeof v === "number" ? v : 0);

/** The balance effect of one endorsement event, from the amounts recorded on it. */
export function endorsementNetCents(e: Pick<PolicyEventView, "type" | "before" | "after">): number {
  switch (e.type) {
    case "endorsement_added":
      return n(o(e.after).chargeCents);
    case "endorsement_corrected":
      return n(o(e.after).netCents);
    case "endorsement_voided":
      return -n(o(e.before).chargeCents);
    default:
      return 0;
  }
}

/** Every endorsement across the business's policies, newest first. */
export function endorsementRows(portal: CustomerPortal): EndorsementRow[] {
  return portal.policies
    .flatMap((p) => p.events.filter((e) => e.type in ENDORSEMENT_TAGS).map((event) => ({ event, policyId: p.snapshot.id, policyNumber: p.policyNumber, netCents: endorsementNetCents(event) })))
    .sort((a, b) => b.event.createdAt.localeCompare(a.event.createdAt));
}
