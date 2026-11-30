import { and, eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { integrationEvents, payments } from "@/db/schema";
import { loadPolicySnapshot } from "../ledger/snapshot";
import { startCheckout } from "../services/checkout";
import { addEndorsement, correctEffectiveDate } from "../services/endorsements";
import { addCustomer, ownerOf } from "../services/fixtures";
import { issuePolicy } from "../services/policies";
import { handleStripeEvent } from "../services/stripe-events";
import { fakeGateway } from "../stripe/fake-gateway";
import { createTestDb } from "../test-db";
import { fakeMailer } from "./fake-mailer";
import { makeNotifier } from "./notify";

const INBOX = "inbox@example.com";

async function setup(opts: { fail?: string } = {}) {
  const { db, broker } = await createTestDb();
  const customerId = await addCustomer(db, broker);
  const fm = fakeMailer(opts);
  const notify = makeNotifier(db, fm.mailer, INBOX);
  const issued = await issuePolicy(db, broker, { customerId, startOn: "2026-10-01", endOn: "2027-10-01", addOns: [], idempotencyKey: crypto.randomUUID() }, { asOf: "2026-10-01" });
  if (!issued.ok) throw new Error(issued.error.code);
  return { db, broker, customerId, fm, notify, policyId: issued.value.policyId };
}

test("policy issued email goes to the demo inbox and names the real recipient", async () => {
  const { fm, notify, policyId } = await setup();
  await notify.policyIssued(policyId);
  expect(fm.sent).toHaveLength(1);
  expect(fm.sent[0]).toMatchObject({ to: INBOX, subject: expect.stringMatching(/^Your policy PL-2026-\d{5} is active$/) });
  expect(fm.sent[0]!.text).toContain("General Liability, $1,800/yr × 365 of 365 days = $1,800.00");
  expect(fm.sent[0]!.text).toContain("meant for brightsidecoffeeco@test.test");
});

test("correction email uses the balance-aware sentence and the reason", async () => {
  const { db, broker, fm, notify, policyId } = await setup();
  const added = await addEndorsement(db, broker, { policyId, coverageCode: "cyber", effectiveOn: "2026-11-01", expectedChargeCents: 109808, idempotencyKey: crypto.randomUUID() }, { asOf: "2026-11-01" });
  if (!added.ok) throw new Error();
  const chargeId = (await loadPolicySnapshot(db, policyId))!.entries.find((e) => e.type === "endorsement_charge")!.id;
  const fixed = await correctEffectiveDate(db, broker, { policyId, coverageLineId: added.value.lineId, newEffectiveOn: "2026-10-25", reason: "Signed contract shows Oct 25", expectedChargeEntryId: chargeId, expectedNewChargeCents: 112110, idempotencyKey: crypto.randomUUID() }, { asOf: "2026-11-22" });
  if (!fixed.ok) throw new Error();
  await notify.endorsementCorrected(policyId, added.value.lineId, fixed.value, "Signed contract shows Oct 25", "k-fix");
  const mail = fm.sent.at(-1)!;
  expect(mail.subject).toBe("We corrected your Cyber add-on start date");
  expect(mail.text).toContain("Because it started 7 days earlier, you owe $23.02 more.");
  expect(mail.text).toContain("Reason: Signed contract shows Oct 25");
  expect(mail.text).toContain("Amount due now: $2,921.10");
});

test("a retried payment-success webhook sends one receipt", async () => {
  const { db, broker, customerId, fm, notify, policyId } = await setup();
  await startCheckout(db, fakeGateway().gateway, ownerOf(broker, customerId), { policyId, idempotencyKey: crypto.randomUUID() }, { origin: "http://x" });
  const [p] = await db.select().from(payments).where(eq(payments.policyId, policyId));
  const object = { id: p!.stripeCheckoutSessionId, payment_status: "paid", payment_intent: "pi_9", metadata: { paymentId: p!.id, policyId } };
  await handleStripeEvent(db, { id: "evt_a", type: "checkout.session.completed", data: { object } }, { asOf: "2026-10-02" }, notify);
  await handleStripeEvent(db, { id: "evt_b", type: "checkout.session.async_payment_succeeded", data: { object } }, { asOf: "2026-10-02" }, notify);
  const receipts = fm.sent.filter((m) => m.subject.startsWith("Payment received"));
  expect(receipts).toHaveLength(1);
  expect(receipts[0]!.text).toContain("Stripe reference: pi_9");
  expect(receipts[0]!.text).toContain("You're all paid up.");
});

test("if Resend fails, nothing throws and the failure is logged", async () => {
  const { db, notify, policyId } = await setup({ fail: "Invalid API key" });
  await expect(notify.policyIssued(policyId)).resolves.toBeUndefined();
  const rows = await db.select().from(integrationEvents).where(and(eq(integrationEvents.provider, "resend"), eq(integrationEvents.type, "email.failed")));
  expect(rows).toHaveLength(1);
});

test("each correction gets its own email key, even when dates and balances repeat (debrief back-and-forth)", async () => {
  const { db, broker, fm, notify, policyId } = await setup();
  const added = await addEndorsement(db, broker, { policyId, coverageCode: "cyber", effectiveOn: "2026-11-01", expectedChargeCents: 109808, idempotencyKey: crypto.randomUUID() }, { asOf: "2026-11-01" });
  if (!added.ok) throw new Error();
  const p = { oldEffectiveOn: "2026-11-01", newEffectiveOn: "2026-10-25", oldChargeCents: 109808, newChargeCents: 112110, netCents: 2302, balanceBeforeCents: 0, balanceAfterCents: 2302 };
  await notify.endorsementCorrected(policyId, added.value.lineId, p, "First", "key-1");
  await notify.endorsementCorrected(policyId, added.value.lineId, p, "First", "key-2");
  expect(fm.sent).toHaveLength(2);
  expect(new Set(fm.sent.map((m) => m.idempotencyKey)).size).toBe(2);
});
