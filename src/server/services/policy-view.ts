import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { customers, payments, policies, policyEvents, users } from "@/db/schema";
import { type Balance, computeBalance } from "@/domain/balance";
import { chargeInForce, currentEffectiveOn } from "@/domain/charge-in-force";
import type { CalendarDate } from "@/domain/dates";
import type { Cents } from "@/domain/money";
import type { PolicySnapshot } from "@/domain/types";
import type { SessionUser } from "../auth/session";
import type { DbOrTx } from "../db-types";
import { loadPolicySnapshot } from "../ledger/snapshot";

export interface PolicyEventView {
  id: string;
  type: string;
  effectiveOn: CalendarDate;
  createdAt: string;
  reason: string | null;
  before: unknown;
  after: unknown;
  actorName: string | null;
}

export interface PaymentView {
  id: string;
  direction: "in" | "out";
  amountCents: Cents;
  status: "pending" | "processing" | "succeeded" | "failed";
  failureReason: string | null;
  createdAt: string;
  succeededAt: string | null;
  stripePaymentIntentId: string | null;
  stripeRefundId: string | null;
  /** For refunds: the payment the money goes back to. */
  refundsPaymentId: string | null;
}

export interface PolicyView {
  snapshot: PolicySnapshot;
  policyNumber: string;
  customer: { id: string; businessName: string; contactName: string; email: string };
  events: PolicyEventView[];
  payments: PaymentView[];
  balance: Balance;
  lineCurrent: Record<string, { effectiveOn: CalendarDate; chargeCents: Cents; chargeEntryId: string } | null>;
}

/** Everything a policy page shows. `null` when missing or when an owner asks for another business's policy. */
export async function getPolicyView(db: DbOrTx, viewer: SessionUser, policyId: string): Promise<PolicyView | null> {
  if (!z.uuid().safeParse(policyId).success) return null;
  const [head] = await db
    .select({ policyNumber: policies.policyNumber, customer: { id: customers.id, businessName: customers.businessName, contactName: customers.contactName, email: customers.email } })
    .from(policies)
    .innerJoin(customers, eq(customers.id, policies.customerId))
    .where(eq(policies.id, policyId))
    .limit(1);
  if (!head) return null;
  if (viewer.role === "owner" && viewer.customerId !== head.customer.id) return null;

  const [snapshot, events, paymentRows] = await Promise.all([
    loadPolicySnapshot(db, policyId),
    db
      .select({
        id: policyEvents.id,
        type: policyEvents.type,
        effectiveOn: policyEvents.effectiveOn,
        createdAt: policyEvents.createdAt,
        reason: policyEvents.reason,
        before: policyEvents.before,
        after: policyEvents.after,
        actorName: users.name,
      })
      .from(policyEvents)
      .leftJoin(users, eq(users.id, policyEvents.actorUserId))
      .where(eq(policyEvents.policyId, policyId))
      .orderBy(desc(policyEvents.createdAt)),
    db.select().from(payments).where(eq(payments.policyId, policyId)).orderBy(desc(payments.createdAt)),
  ]);
  if (!snapshot) return null;

  const lineCurrent: PolicyView["lineCurrent"] = {};
  for (const line of snapshot.lines) {
    const charge = chargeInForce(snapshot, line.id);
    const effectiveOn = currentEffectiveOn(snapshot, line.id);
    lineCurrent[line.id] = charge && effectiveOn ? { effectiveOn, chargeCents: charge.amountCents, chargeEntryId: charge.id } : null;
  }

  return {
    snapshot,
    policyNumber: head.policyNumber,
    customer: head.customer,
    events: events.map((e) => ({ ...e, createdAt: e.createdAt.toISOString() })),
    payments: paymentRows.map((p) => ({
      id: p.id,
      direction: p.direction,
      amountCents: p.amountCents,
      status: p.status,
      failureReason: p.failureReason,
      createdAt: p.createdAt.toISOString(),
      succeededAt: p.succeededAt?.toISOString() ?? null,
      stripePaymentIntentId: p.stripePaymentIntentId,
      stripeRefundId: p.stripeRefundId,
      refundsPaymentId: p.refundsPaymentId,
    })),
    balance: computeBalance(snapshot.entries),
    lineCurrent,
  };
}
