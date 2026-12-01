import { and, eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { ledgerEntries, payments } from "@/db/schema";
import { computeBalance } from "@/domain/balance";
import { loadPolicySnapshot } from "../ledger/snapshot";
import { fakeGateway } from "../stripe/fake-gateway";
import { createTestDb } from "../test-db";
import { cancelPolicy } from "./cancellation";
import { startCheckout } from "./checkout";
import { addEndorsement, correctEffectiveDate } from "./endorsements";
import { addCustomer, ownerOf } from "./fixtures";
import { issuePolicy } from "./policies";
import { REFUND_FAILED, refundCredit } from "./refunds";
import { handleStripeEvent } from "./stripe-events";

let n = 0;
const evt = (type: string, object: Record<string, unknown>) => ({ id: `evt_r${++n}`, type, data: { object } });

/** Pays whatever is due through the (fake) checkout + webhook path. */
async function payDue(db: Awaited<ReturnType<typeof createTestDb>>["db"], owner: ReturnType<typeof ownerOf>, policyId: string, pi: string, asOf: string) {
  await startCheckout(db, fakeGateway().gateway, owner, { policyId, idempotencyKey: crypto.randomUUID() }, { origin: "http://x" });
  const [p] = await db.select().from(payments).where(and(eq(payments.policyId, policyId), eq(payments.status, "pending")));
  await handleStripeEvent(db, evt("checkout.session.completed", { id: p!.stripeCheckoutSessionId, payment_status: "paid", payment_intent: pi, metadata: { paymentId: p!.id, policyId } }), { asOf });
}

/** Debrief: GL paid (pi_A), Cyber Nov 1 paid (pi_B). */
async function paidDebrief() {
  const { db, broker } = await createTestDb();
  const customerId = await addCustomer(db, broker);
  const owner = ownerOf(broker, customerId);
  const issued = await issuePolicy(db, broker, { customerId, startOn: "2026-10-01", endOn: "2027-10-01", addOns: [], idempotencyKey: crypto.randomUUID() }, { asOf: "2026-10-01" });
  if (!issued.ok) throw new Error(issued.error.code);
  const policyId = issued.value.policyId;
  await payDue(db, owner, policyId, "pi_A", "2026-10-01");
  const added = await addEndorsement(db, broker, { policyId, coverageCode: "cyber", effectiveOn: "2026-11-01", expectedChargeCents: 109808, idempotencyKey: crypto.randomUUID() }, { asOf: "2026-11-01" });
  if (!added.ok) throw new Error(added.error.code);
  await payDue(db, owner, policyId, "pi_B", "2026-11-01");
  return { db, broker, owner, policyId, lineId: added.value.lineId };
}

const balanceOf = async (db: Awaited<ReturnType<typeof createTestDb>>["db"], policyId: string) => computeBalance((await loadPolicySnapshot(db, policyId))!.entries).balanceCents;

test("date moved later after paying → $23.01 credit → refund to the newest payment", async () => {
  const { db, broker, policyId, lineId } = await paidDebrief();
  const snap = await loadPolicySnapshot(db, policyId);
  const chargeId = snap!.entries.find((e) => e.type === "endorsement_charge")!.id;
  await correctEffectiveDate(db, broker, { policyId, coverageLineId: lineId, newEffectiveOn: "2026-11-08", reason: "Started a week later", expectedChargeEntryId: chargeId, expectedNewChargeCents: 107507, idempotencyKey: crypto.randomUUID() }, { asOf: "2026-11-22" });
  expect(await balanceOf(db, policyId)).toBe(-2301);

  const fake = fakeGateway();
  const r = await refundCredit(db, fake.gateway, broker, { policyId, expectedCreditCents: 2301, idempotencyKey: crypto.randomUUID() }, { asOf: "2026-11-23" });
  expect(r).toMatchObject({ ok: true, value: { refundedCents: 2301, parts: [{ amountCents: 2301, status: "succeeded" }] } });
  expect(fake.refunds.map((x) => [x.paymentIntentId, x.amountCents])).toEqual([["pi_B", 2301]]);
  expect(await balanceOf(db, policyId)).toBe(0);
  const refundEntry = (await loadPolicySnapshot(db, policyId))!.entries.at(-1);
  expect(refundEntry).toMatchObject({ type: "refund", amountCents: 2301 });
});

test("cancellation refund splits across payments, newest first", async () => {
  const { db, broker, policyId } = await paidDebrief();
  const c = await cancelPolicy(db, broker, { policyId, cancelOn: "2026-10-15", reason: "Business closed", expectedTotalCreditCents: 173096 + 109808, idempotencyKey: crypto.randomUUID() }, { asOf: "2026-11-23" });
  expect(c).toMatchObject({ ok: true, value: { refundDueCents: 282904 } });
  const fake = fakeGateway();
  const r = await refundCredit(db, fake.gateway, broker, { policyId, expectedCreditCents: 282904, idempotencyKey: crypto.randomUUID() }, { asOf: "2026-11-23" });
  expect(r.ok).toBe(true);
  expect(fake.refunds.map((x) => [x.paymentIntentId, x.amountCents])).toEqual([["pi_B", 109808], ["pi_A", 173096]]);
  expect(await balanceOf(db, policyId)).toBe(0);
});

test("cancelling a paid policy records its refund in the same transaction, so a crash before Stripe is called can't lose it", async () => {
  const { db, broker, policyId } = await paidDebrief();
  const c = await cancelPolicy(db, broker, { policyId, cancelOn: "2026-10-15", reason: "Business closed", expectedTotalCreditCents: 282904, idempotencyKey: crypto.randomUUID() }, { asOf: "2026-11-23" });
  expect(c).toMatchObject({ ok: true, value: { refundDueCents: 282904 } });
  // Nothing has been sent to Stripe yet: the refund waits as pending rows, and the credit is still on the ledger.
  const recorded = await db.select().from(payments).where(eq(payments.direction, "out"));
  expect(recorded.map((r) => [r.status, r.stripeRefundId, r.amountCents]).sort()).toEqual([["pending", null, 109808], ["pending", null, 173096]]);
  expect(await balanceOf(db, policyId)).toBe(-282904);
  // Sending them (the cancel action does this straight away; the broker's "Retry refund" does it after a crash).
  const fake = fakeGateway();
  expect(await refundCredit(db, fake.gateway, broker, { policyId, expectedCreditCents: 282904, idempotencyKey: crypto.randomUUID() }, { asOf: "2026-11-23" })).toMatchObject({ ok: true, value: { refundedCents: 282904 } });
  expect(fake.refunds).toHaveLength(2);
  expect(await balanceOf(db, policyId)).toBe(0);
});

test("guards: no credit, stale amount, owners can't refund", async () => {
  const { db, broker, owner, policyId, lineId } = await paidDebrief();
  const fake = fakeGateway();
  expect(await refundCredit(db, fake.gateway, broker, { policyId, expectedCreditCents: 0, idempotencyKey: crypto.randomUUID() }, { asOf: "2026-11-23" })).toMatchObject({ ok: false, error: { code: "nothing_to_refund" } });
  expect(await refundCredit(db, fake.gateway, owner, { policyId, expectedCreditCents: 0, idempotencyKey: crypto.randomUUID() }, { asOf: "2026-11-23" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
  // Moving the Cyber date a week later leaves a $23.01 credit; a preview showing another amount is stale.
  const chargeId = (await loadPolicySnapshot(db, policyId))!.entries.find((e) => e.type === "endorsement_charge")!.id;
  await correctEffectiveDate(db, broker, { policyId, coverageLineId: lineId, newEffectiveOn: "2026-11-08", reason: "Started a week later", expectedChargeEntryId: chargeId, expectedNewChargeCents: 107507, idempotencyKey: crypto.randomUUID() }, { asOf: "2026-11-22" });
  expect(await refundCredit(db, fake.gateway, broker, { policyId, expectedCreditCents: 1, idempotencyKey: crypto.randomUUID() }, { asOf: "2026-11-23" })).toMatchObject({ ok: false, error: { code: "stale_preview" } });
  expect(fake.refunds).toHaveLength(0);
});

test("a pending refund blocks another, and its webhook books it exactly once", async () => {
  const { db, broker, policyId } = await paidDebrief();
  const c = await cancelPolicy(db, broker, { policyId, cancelOn: "2027-04-01", reason: "Business closed", expectedTotalCreditCents: 150411, idempotencyKey: crypto.randomUUID() }, { asOf: "2026-11-23" });
  expect(c).toMatchObject({ ok: true, value: { refundDueCents: 150411 } });
  const credit = 150411;
  const fake = fakeGateway({ refundStatus: "pending" });
  const r = await refundCredit(db, fake.gateway, broker, { policyId, expectedCreditCents: credit, idempotencyKey: crypto.randomUUID() }, { asOf: "2026-11-23" });
  if (!r.ok) throw new Error(r.error.code);
  expect(await refundCredit(db, fake.gateway, broker, { policyId, expectedCreditCents: credit, idempotencyKey: crypto.randomUUID() }, { asOf: "2026-11-23" })).toMatchObject({ ok: false, error: { code: "refund_pending" } });
  expect(await balanceOf(db, policyId)).toBe(-credit);

  const [row] = await db.select().from(payments).where(eq(payments.direction, "out"));
  const e = evt("refund.updated", { id: row!.stripeRefundId, status: "succeeded", amount: row!.amountCents, metadata: { refundPaymentId: row!.id, policyId } });
  await handleStripeEvent(db, e, { asOf: "2026-11-24" });
  await handleStripeEvent(db, evt("refund.updated", { id: row!.stripeRefundId, status: "succeeded", amount: row!.amountCents, metadata: { refundPaymentId: row!.id, policyId } }), { asOf: "2026-11-24" });
  expect(await db.select().from(ledgerEntries).where(eq(ledgerEntries.type, "refund"))).toHaveLength(1);
  expect(await balanceOf(db, policyId)).toBe(-credit + row!.amountCents);
});

test("a refund confirmed by webhook before its Stripe id was saved still records the re_ reference", async () => {
  const { db, broker, policyId } = await paidDebrief();
  await cancelPolicy(db, broker, { policyId, cancelOn: "2027-04-01", reason: "Business closed", expectedTotalCreditCents: 150411, idempotencyKey: crypto.randomUUID() }, { asOf: "2026-11-23" });
  const [src] = await db.select().from(payments).where(and(eq(payments.direction, "in"), eq(payments.status, "succeeded")));
  const [row] = await db.insert(payments).values({ policyId, direction: "out", amountCents: 1000, status: "pending", refundsPaymentId: src!.id }).returning();
  await handleStripeEvent(db, evt("refund.created", { id: "re_early_1", status: "succeeded", metadata: { refundPaymentId: row!.id, policyId } }), { asOf: "2026-11-24" });
  const entry = (await loadPolicySnapshot(db, policyId))!.entries.find((e) => e.paymentId === row!.id)!;
  expect(entry.explanation.inputs.stripeRefundId).toBe("re_early_1");
});

test("Stripe times out after creating a refund: the row stays pending, and a retry resends it with the same key (no double refund)", async () => {
  const { db, broker, policyId } = await paidDebrief();
  await cancelPolicy(db, broker, { policyId, cancelOn: "2027-04-01", reason: "Business closed", expectedTotalCreditCents: 150411, idempotencyKey: crypto.randomUUID() }, { asOf: "2026-11-23" });
  const fake = fakeGateway({ refundFailsOnce: "timeout" });
  const first = await refundCredit(db, fake.gateway, broker, { policyId, expectedCreditCents: 150411, idempotencyKey: crypto.randomUUID() }, { asOf: "2026-11-23" });
  // Split newest-first: $1,098.08 from the Cyber payment (its answer is lost), $406.03 from the GL payment.
  expect(first).toMatchObject({ ok: true, value: { parts: [{ amountCents: 109808, status: "pending" }, { amountCents: 40603, status: "succeeded" }] } });
  expect(await balanceOf(db, policyId)).toBe(-109808);

  const retry = await refundCredit(db, fake.gateway, broker, { policyId, expectedCreditCents: 109808, idempotencyKey: crypto.randomUUID() }, { asOf: "2026-11-23" });
  expect(retry).toMatchObject({ ok: true, value: { refundedCents: 109808, parts: [{ amountCents: 109808, status: "succeeded" }] } });
  // Stripe saw two refunds, not three: the retry reused the lost one's key.
  expect(fake.refunds).toHaveLength(2);
  expect(await db.select().from(payments).where(eq(payments.direction, "out"))).toHaveLength(2);
  expect(await balanceOf(db, policyId)).toBe(0);
});

test("a refund Stripe rejects is marked failed and can be tried again", async () => {
  const { db, broker, policyId } = await paidDebrief();
  await cancelPolicy(db, broker, { policyId, cancelOn: "2027-04-01", reason: "Business closed", expectedTotalCreditCents: 150411, idempotencyKey: crypto.randomUUID() }, { asOf: "2026-11-23" });
  const fake = fakeGateway({ refundFailsOnce: "rejected" });
  const first = await refundCredit(db, fake.gateway, broker, { policyId, expectedCreditCents: 150411, idempotencyKey: crypto.randomUUID() }, { asOf: "2026-11-23" });
  expect(first).toMatchObject({ ok: true, value: { refundedCents: 40603, parts: [{ amountCents: 109808, status: "failed" }, { status: "succeeded" }] } });
  // The customer sees plain words, not Stripe's error text.
  const [failed] = await db.select().from(payments).where(and(eq(payments.direction, "out"), eq(payments.status, "failed")));
  expect(failed!.failureReason).toBe(REFUND_FAILED);
  const retry = await refundCredit(db, fake.gateway, broker, { policyId, expectedCreditCents: 109808, idempotencyKey: crypto.randomUUID() }, { asOf: "2026-11-23" });
  expect(retry).toMatchObject({ ok: true, value: { refundedCents: 109808 } });
  expect(await balanceOf(db, policyId)).toBe(0);
});

test("a payment that lands after cancellation leaves a credit, which is refunded automatically", async () => {
  const { db, broker } = await createTestDb();
  const customerId = await addCustomer(db, broker);
  const owner = ownerOf(broker, customerId);
  const issued = await issuePolicy(db, broker, { customerId, startOn: "2026-10-01", endOn: "2027-10-01", addOns: [], idempotencyKey: crypto.randomUUID() }, { asOf: "2026-10-01" });
  if (!issued.ok) throw new Error(issued.error.code);
  const policyId = issued.value.policyId;
  // The customer opens a $1,800 checkout page, then the broker cancels before they pay.
  await startCheckout(db, fakeGateway().gateway, owner, { policyId, idempotencyKey: crypto.randomUUID() }, { origin: "http://x" });
  const [page] = await db.select().from(payments).where(eq(payments.policyId, policyId));
  const c = await cancelPolicy(db, broker, { policyId, cancelOn: "2027-04-01", reason: "Business closed", expectedTotalCreditCents: 90247, idempotencyKey: crypto.randomUUID() }, { asOf: "2026-11-23" });
  expect(c).toMatchObject({ ok: true, value: { amountDueCents: 89753 } });

  const fake = fakeGateway();
  const refunded: string[] = [];
  await handleStripeEvent(
    db,
    evt("checkout.session.completed", { id: page!.stripeCheckoutSessionId, payment_status: "paid", payment_intent: "pi_late", metadata: { paymentId: page!.id, policyId } }),
    { asOf: "2026-11-24" },
    { paymentReceived: async () => {}, refundSent: async (_p, id) => void refunded.push(id) },
    fake.gateway,
  );
  expect(fake.refunds.map((r) => [r.paymentIntentId, r.amountCents])).toEqual([["pi_late", 90247]]);
  expect(refunded).toHaveLength(1);
  expect(await balanceOf(db, policyId)).toBe(0);
});
