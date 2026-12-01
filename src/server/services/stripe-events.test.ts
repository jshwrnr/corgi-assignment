import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { integrationEvents, ledgerEntries, payments, policyEvents } from "@/db/schema";
import { computeBalance } from "@/domain/balance";
import { loadPolicySnapshot } from "../ledger/snapshot";
import { fakeGateway } from "../stripe/fake-gateway";
import { createTestDb } from "../test-db";
import { startCheckout } from "./checkout";
import { addCustomer, ownerOf } from "./fixtures";
import { issuePolicy } from "./policies";
import { handleStripeEvent } from "./stripe-events";

const ctx = { asOf: "2026-10-05" };
let n = 0;
const evt = (type: string, object: Record<string, unknown>) => ({ id: `evt_${++n}`, type, data: { object } });

async function pendingPayment() {
  const { db, broker } = await createTestDb();
  const customerId = await addCustomer(db, broker);
  const r = await issuePolicy(db, broker, { customerId, startOn: "2026-10-01", endOn: "2027-10-01", addOns: [], idempotencyKey: crypto.randomUUID() }, { asOf: "2026-10-01" });
  if (!r.ok) throw new Error(r.error.code);
  await startCheckout(db, fakeGateway().gateway, ownerOf(broker, customerId), { policyId: r.value.policyId, idempotencyKey: crypto.randomUUID() }, { origin: "http://x" });
  const [p] = await db.select().from(payments).where(eq(payments.policyId, r.value.policyId));
  const session = (over: Record<string, unknown> = {}) => ({ id: p!.stripeCheckoutSessionId, client_reference_id: p!.id, payment_intent: "pi_123", metadata: { paymentId: p!.id, policyId: r.value.policyId }, ...over });
  return { db, policyId: r.value.policyId, paymentId: p!.id, session, owner: ownerOf(broker, customerId) };
}

const status = async (db: Awaited<ReturnType<typeof pendingPayment>>["db"], id: string) => (await db.select().from(payments).where(eq(payments.id, id)))[0]!;

test("card payment completes → payment succeeded and one ledger entry", async () => {
  const { db, policyId, paymentId, session } = await pendingPayment();
  await handleStripeEvent(db, evt("checkout.session.completed", session({ payment_status: "paid" })), ctx);
  expect(await status(db, paymentId)).toMatchObject({ status: "succeeded", stripePaymentIntentId: "pi_123" });
  const snap = await loadPolicySnapshot(db, policyId);
  expect(snap!.entries.at(-1)).toMatchObject({ type: "payment", amountCents: -180000, paymentId, postedOn: "2026-10-05", coverageEffectiveOn: null });
  expect(computeBalance(snap!.entries).balanceCents).toBe(0);
  expect((await db.select().from(policyEvents).where(eq(policyEvents.type, "payment_succeeded"))).length).toBe(1);
});

test("the same event delivered twice is processed once", async () => {
  const { db, policyId, session } = await pendingPayment();
  const e = evt("checkout.session.completed", session({ payment_status: "paid" }));
  expect(await handleStripeEvent(db, e, ctx)).toEqual({ duplicate: false });
  expect(await handleStripeEvent(db, e, ctx)).toEqual({ duplicate: true });
  expect(await db.select().from(ledgerEntries).where(eq(ledgerEntries.type, "payment"))).toHaveLength(1);
  expect(await db.select().from(integrationEvents)).toHaveLength(1);
  expect(policyId).toBeTruthy();
});

test("a second success event for the same payment doesn't book it twice", async () => {
  const { db, session } = await pendingPayment();
  await handleStripeEvent(db, evt("checkout.session.completed", session({ payment_status: "paid" })), ctx);
  await handleStripeEvent(db, evt("checkout.session.async_payment_succeeded", session({ payment_status: "paid" })), ctx);
  expect(await db.select().from(ledgerEntries).where(eq(ledgerEntries.type, "payment"))).toHaveLength(1);
});

test("bank payment: processing first, then succeeded", async () => {
  const { db, paymentId, session } = await pendingPayment();
  await handleStripeEvent(db, evt("checkout.session.completed", session({ payment_status: "unpaid" })), ctx);
  expect((await status(db, paymentId)).status).toBe("processing");
  expect(await db.select().from(ledgerEntries).where(eq(ledgerEntries.type, "payment"))).toHaveLength(0);
  await handleStripeEvent(db, evt("checkout.session.async_payment_succeeded", session({ payment_status: "paid" })), ctx);
  expect((await status(db, paymentId)).status).toBe("succeeded");
  expect(await db.select().from(ledgerEntries).where(eq(ledgerEntries.type, "payment"))).toHaveLength(1);
});

test("out of order: a late 'processing' never undoes 'succeeded'", async () => {
  const { db, paymentId, session } = await pendingPayment();
  await handleStripeEvent(db, evt("checkout.session.async_payment_succeeded", session({ payment_status: "paid" })), ctx);
  await handleStripeEvent(db, evt("checkout.session.completed", session({ payment_status: "unpaid" })), ctx);
  expect((await status(db, paymentId)).status).toBe("succeeded");
});

test("declined card → failed with Stripe's reason; a later success still books it", async () => {
  const { db, paymentId, session } = await pendingPayment();
  await handleStripeEvent(db, evt("payment_intent.payment_failed", { id: "pi_123", metadata: { paymentId }, last_payment_error: { message: "Your card was declined." } }), ctx);
  expect(await status(db, paymentId)).toMatchObject({ status: "failed", failureReason: "Your card was declined." });
  expect((await db.select().from(policyEvents).where(eq(policyEvents.type, "payment_failed"))).length).toBe(1);
  await handleStripeEvent(db, evt("checkout.session.completed", session({ payment_status: "paid" })), ctx);
  expect((await status(db, paymentId)).status).toBe("succeeded");
});

test("bank payment fails later; expired checkout fails a pending payment", async () => {
  const a = await pendingPayment();
  await handleStripeEvent(a.db, evt("checkout.session.completed", a.session({ payment_status: "unpaid" })), ctx);
  await handleStripeEvent(a.db, evt("checkout.session.async_payment_failed", a.session({ payment_status: "unpaid" })), ctx);
  expect(await status(a.db, a.paymentId)).toMatchObject({ status: "failed", failureReason: "The bank payment didn't go through." });
  const b = await pendingPayment();
  await handleStripeEvent(b.db, evt("checkout.session.expired", b.session({ status: "expired" })), ctx);
  expect(await status(b.db, b.paymentId)).toMatchObject({ status: "failed", failureReason: "The checkout page expired before payment." });
});

test("events for unknown payments are logged but change nothing", async () => {
  const { db } = await pendingPayment();
  const r = await handleStripeEvent(db, evt("checkout.session.completed", { id: "cs_other", payment_status: "paid", metadata: { paymentId: crypto.randomUUID() } }), ctx);
  expect(r).toEqual({ duplicate: false });
  expect(await db.select().from(ledgerEntries).where(eq(ledgerEntries.type, "payment"))).toHaveLength(0);
  expect(await db.select().from(integrationEvents)).toHaveLength(1);
});

test("an event stored but never processed (crash mid-way) is processed when Stripe retries", async () => {
  const { db, paymentId, session } = await pendingPayment();
  const e = evt("checkout.session.completed", session({ payment_status: "paid" }));
  // Simulate the first delivery crashing after the event row was saved.
  await db.insert(integrationEvents).values({ provider: "stripe", eventId: e.id, type: e.type, payload: e as never });
  expect(await handleStripeEvent(db, e, ctx)).toEqual({ duplicate: false });
  expect((await status(db, paymentId)).status).toBe("succeeded");
  expect(await handleStripeEvent(db, e, ctx)).toEqual({ duplicate: true });
  expect(await db.select().from(ledgerEntries).where(eq(ledgerEntries.type, "payment"))).toHaveLength(1);
});

test("a late 'processing' can't revive a bank payment that failed or an expired checkout", async () => {
  const a = await pendingPayment();
  await handleStripeEvent(a.db, evt("checkout.session.async_payment_failed", a.session({ payment_status: "unpaid" })), ctx);
  await handleStripeEvent(a.db, evt("checkout.session.completed", a.session({ payment_status: "unpaid" })), ctx);
  expect((await status(a.db, a.paymentId)).status).toBe("failed");
  const b = await pendingPayment();
  await handleStripeEvent(b.db, evt("payment_intent.payment_failed", { id: "pi_x", metadata: { paymentId: b.paymentId }, last_payment_error: { message: "Your card was declined." } }), ctx);
  await handleStripeEvent(b.db, evt("checkout.session.completed", b.session({ payment_status: "unpaid" })), ctx);
  expect((await status(b.db, b.paymentId)).status).toBe("processing");
});

test("emails typed into Stripe Checkout are redacted before the event is stored", async () => {
  const { db, session } = await pendingPayment();
  await handleStripeEvent(db, evt("checkout.session.completed", session({ payment_status: "paid", customer_details: { email: "real.person@gmail.com", name: "Ava" } })), ctx);
  const [row] = await db.select().from(integrationEvents);
  expect(JSON.stringify(row!.payload)).not.toContain("real.person@gmail.com");
  expect(JSON.stringify(row!.payload)).toContain("<redacted email>");
});

test("a bank payment that fails with payment_intent.payment_failed first is a bank failure, and the customer can pay again", async () => {
  const { db, policyId, paymentId, session, owner } = await pendingPayment();
  await handleStripeEvent(db, evt("checkout.session.completed", session({ payment_status: "unpaid" })), ctx);
  // Stripe doesn't order these two; the payment intent's failure can arrive before the session's.
  await handleStripeEvent(db, evt("payment_intent.payment_failed", { id: "pi_123", metadata: { paymentId, policyId }, last_payment_error: { message: "Account closed" } }), ctx);
  await handleStripeEvent(db, evt("checkout.session.async_payment_failed", session()), ctx);
  expect(await status(db, paymentId)).toMatchObject({ status: "failed", failureKind: "bank_failed" });

  // The finished Checkout page can't be closed (Stripe says it's complete); it mustn't block a new payment.
  const { gateway, sessionsCreated } = fakeGateway({ expireResult: "already_complete" });
  const again = await startCheckout(db, gateway, owner, { policyId, idempotencyKey: crypto.randomUUID() }, { origin: "http://x" });
  expect(again.ok).toBe(true);
  expect(sessionsCreated).toHaveLength(1);
});
