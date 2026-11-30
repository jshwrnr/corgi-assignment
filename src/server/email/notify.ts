import { eq } from "drizzle-orm";
import { payments } from "@/db/schema";
import { computeBalance } from "@/domain/balance";
import { COVERAGES } from "@/domain/catalog";
import { chargeInForce } from "@/domain/charge-in-force";
import type { CancellationPreview } from "@/domain/cancellation";
import type { CorrectionPreview } from "@/domain/correction";
import { describeCorrectionForCustomer, describeEventForCustomer } from "@/domain/customer-copy";
import type { CalendarDate } from "@/domain/dates";
import type { SessionUser } from "../auth/session";
import type { AppDb } from "../db-types";
import { getPolicyView, type PolicyView } from "../services/policy-view";
import type { Mailer } from "./mailer";
import { type EmailKind, sendLogged } from "./send";
import * as t from "./templates";

const SYSTEM: SessionUser = { userId: "system", role: "broker", customerId: null, name: "Policyline", email: "system@policyline.test" };

/**
 * Customer notifications. Each loads the policy fresh, renders a template and sends it through `sendLogged`
 * (which never throws). Call them after the database change has committed.
 */
export function makeNotifier(db: AppDb, mailer: Mailer, deliverTo: string) {
  async function send(policyId: string, kind: EmailKind, key: string, build: (view: PolicyView, ctx: t.EmailContext) => t.Email | null) {
    try {
      const view = await getPolicyView(db, SYSTEM, policyId);
      if (!view) return;
      const ctx: t.EmailContext = { businessName: view.customer.businessName, contactName: view.customer.contactName, policyNumber: view.policyNumber, intendedTo: view.customer.email };
      const email = build(view, ctx);
      if (!email) return;
      await sendLogged(db, mailer, { policyId, kind, intendedTo: view.customer.email, deliverTo, email, idempotencyKey: `${kind}:${key}` });
    } catch {
      // Notifications must never break the action that triggered them.
    }
  }
  const balance = (v: PolicyView) => computeBalance(v.snapshot.entries).balanceCents;

  return {
    policyIssued: (policyId: string) =>
      send(policyId, "policy_issued", policyId, (v, ctx) => {
        const lines = v.snapshot.lines.map((l) => {
          const c = chargeInForce(v.snapshot, l.id);
          return { name: COVERAGES[l.coverageCode].name, cents: c?.amountCents ?? 0, calc: c?.explanation.text ?? "" };
        });
        return t.policyIssued({ ctx, startOn: v.snapshot.startOn, endOn: v.snapshot.endOn, lines, totalCents: lines.reduce((s, l) => s + l.cents, 0) });
      }),

    endorsementAdded: (policyId: string, lineId: string, key: string = lineId) =>
      send(policyId, "endorsement_added", key, (v, ctx) => {
        const line = v.snapshot.lines.find((l) => l.id === lineId);
        const charge = chargeInForce(v.snapshot, lineId);
        if (!line || !charge) return null;
        return t.endorsementAdded({ ctx, coverageName: COVERAGES[line.coverageCode].name, effectiveOn: line.effectiveOn, chargeCents: charge.amountCents, calc: charge.explanation.text, balanceAfterCents: balance(v) });
      }),

    /** `key` is the action's own idempotency key, so every correction is its own email (dates can repeat in a debrief). */
    endorsementCorrected: (policyId: string, lineId: string, p: CorrectionPreview, reason: string, key: string) =>
      send(policyId, "endorsement_corrected", key, (v, ctx) => {
        const line = v.snapshot.lines.find((l) => l.id === lineId);
        if (!line) return null;
        const name = COVERAGES[line.coverageCode].name;
        return t.dateCorrected({
          ctx,
          coverageName: name,
          sentence: describeCorrectionForCustomer(p, name),
          oldEffectiveOn: p.oldEffectiveOn,
          newEffectiveOn: p.newEffectiveOn,
          oldChargeCents: p.oldChargeCents,
          newChargeCents: p.newChargeCents,
          reason,
          // Same moment as the sentence above (the balance right after this correction).
          balanceAfterCents: p.balanceAfterCents,
        });
      }),

    endorsementVoided: (policyId: string, lineId: string, reversedCents: number, reason: string, key: string = lineId) =>
      send(policyId, "endorsement_voided", key, (v, ctx) => {
        const line = v.snapshot.lines.find((l) => l.id === lineId);
        if (!line) return null;
        return t.endorsementRemoved({ ctx, coverageName: COVERAGES[line.coverageCode].name, reversedCents, reason, balanceAfterCents: balance(v) });
      }),

    policyCancelled: (policyId: string, cancelOn: CalendarDate, p: CancellationPreview) =>
      send(policyId, "policy_cancelled", policyId, (v, ctx) =>
        t.policyCancelled({
          ctx,
          cancelOn,
          sentence: describeEventForCustomer({ type: "policy_cancelled", before: {}, after: { cancelOn, totalCreditCents: p.totalCreditCents, balanceCents: p.balanceAfterCents } }),
          totalCreditCents: p.totalCreditCents,
        }),
      ),

    paymentReceived: async (policyId: string, paymentId: string) => {
      const [p] = await db.select().from(payments).where(eq(payments.id, paymentId)).limit(1).catch(() => []);
      if (!p) return;
      await send(policyId, "payment_received", paymentId, (v, ctx) =>
        t.paymentReceived({
          ctx,
          amountCents: p.amountCents,
          method: v.snapshot.entries.find((e) => e.paymentId === paymentId)?.explanation.inputs.method === "bank" ? "bank" : "card",
          reference: p.stripePaymentIntentId ?? p.id,
          balanceAfterCents: balance(v),
        }),
      );
    },

    refundSent: async (policyId: string, refundPaymentId: string) => {
      const [r] = await db.select().from(payments).where(eq(payments.id, refundPaymentId)).limit(1).catch(() => []);
      if (!r) return;
      await send(policyId, "refund_sent", refundPaymentId, (_v, ctx) => t.refundSent({ ctx, amountCents: r.amountCents, reference: r.stripeRefundId ?? r.id }));
    },
  };
}

export type Notifier = ReturnType<typeof makeNotifier>;
