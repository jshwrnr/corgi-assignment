import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { payments } from "@/db/schema";
import { loadPolicySnapshot } from "../ledger/snapshot";
import { fakeGateway } from "../stripe/fake-gateway";
import { createTestDb } from "../test-db";
import { cancelPolicy } from "./cancellation";
import { closeOpenCheckouts, startCheckout } from "./checkout";
import { addEndorsement, voidEndorsement } from "./endorsements";
import { addCustomer, ownerOf } from "./fixtures";
import { issuePolicy } from "./policies";

const origin = { origin: "http://localhost:3000" };

async function setup() {
  const { db, broker } = await createTestDb();
  const customerId = await addCustomer(db, broker);
  const r = await issuePolicy(db, broker, { customerId, startOn: "2026-10-01", endOn: "2027-10-01", addOns: ["cyber"], idempotencyKey: crypto.randomUUID() }, { asOf: "2026-10-01" });
  if (!r.ok) throw new Error(r.error.code);
  return { db, broker, customerId, policyId: r.value.policyId, owner: ownerOf(broker, customerId) };
}

test("creates a pending payment for the amount due and a Checkout session", async () => {
  const { db, owner, policyId } = await setup();
  const fake = fakeGateway();
  const r = await startCheckout(db, fake.gateway, owner, { policyId, idempotencyKey: crypto.randomUUID() }, origin);
  expect(r).toMatchObject({ ok: true, value: { url: expect.stringMatching(/^https:\/\/checkout\.stripe\.test\/\d+$/) } });
  expect(fake.sessions[0]).toMatchObject({ amountCents: 300000, policyId, successUrl: `http://localhost:3000/portal/billing/${policyId}?checkout=success`, cancelUrl: `http://localhost:3000/portal/billing/${policyId}?checkout=cancelled` });
  const [p] = await db.select().from(payments).where(eq(payments.policyId, policyId));
  expect(p).toMatchObject({ direction: "in", status: "pending", amountCents: 300000, stripeCheckoutSessionId: expect.stringMatching(/^cs_test_\d+$/) });
  expect(fake.sessions[0]!.paymentId).toBe(p!.id);
});

test("a second click reuses the open session instead of starting another payment", async () => {
  const { db, owner, policyId } = await setup();
  const fake = fakeGateway();
  const first = await startCheckout(db, fake.gateway, owner, { policyId, idempotencyKey: crypto.randomUUID() }, origin);
  const again = await startCheckout(db, fake.gateway, owner, { policyId, idempotencyKey: crypto.randomUUID() }, origin);
  expect(again).toEqual(first);
  expect(fake.sessions).toHaveLength(1);
  expect(await db.select().from(payments).where(eq(payments.policyId, policyId))).toHaveLength(1);
});

test("a processing bank payment blocks paying again", async () => {
  const { db, owner, policyId } = await setup();
  const fake = fakeGateway();
  await startCheckout(db, fake.gateway, owner, { policyId, idempotencyKey: crypto.randomUUID() }, origin);
  await db.update(payments).set({ status: "processing" }).where(eq(payments.policyId, policyId));
  expect(await startCheckout(db, fake.gateway, owner, { policyId, idempotencyKey: crypto.randomUUID() }, origin)).toMatchObject({ ok: false, error: { code: "payment_processing" } });
});

test("guards: only the policy's owner, only when something is due", async () => {
  const { db, broker, owner, policyId } = await setup();
  const fake = fakeGateway();
  const otherCustomer = await addCustomer(db, broker, "Other Co");
  expect(await startCheckout(db, fake.gateway, broker, { policyId, idempotencyKey: crypto.randomUUID() }, origin)).toMatchObject({ ok: false, error: { code: "forbidden" } });
  expect(await startCheckout(db, fake.gateway, ownerOf(broker, otherCustomer), { policyId, idempotencyKey: crypto.randomUUID() }, origin)).toMatchObject({ ok: false, error: { code: "policy_not_found" } });
  const otherPolicy = await issuePolicy(db, broker, { customerId: otherCustomer, startOn: "2026-10-01", endOn: "2027-10-01", addOns: [], idempotencyKey: crypto.randomUUID() }, { asOf: "2026-10-01" });
  if (!otherPolicy.ok) throw new Error();
  // Settle the other policy so nothing is due.
  const { ledgerEntries } = await import("@/db/schema");
  await db.insert(ledgerEntries).values({ policyId: otherPolicy.value.policyId, type: "payment", amountCents: -180000, effectiveOn: "2026-10-02", explanation: { label: "Payment", text: "", formula: "", inputs: {} } });
  expect(await startCheckout(db, fake.gateway, ownerOf(broker, otherCustomer), { policyId: otherPolicy.value.policyId, idempotencyKey: crypto.randomUUID() }, origin)).toMatchObject({ ok: false, error: { code: "nothing_due" } });
  expect(fake.sessions).toHaveLength(0);
  expect(owner.role).toBe("owner");
});

import { ledgerEntries as le } from "@/db/schema";

test("if the amount due changed, the old checkout is closed and a new one opens at the new amount", async () => {
  const { db, owner, policyId } = await setup();
  const fake = fakeGateway();
  const first = await startCheckout(db, fake.gateway, owner, { policyId, idempotencyKey: crypto.randomUUID() }, origin);
  // The broker changes something: $23.02 more is due.
  await db.insert(le).values({ policyId, type: "correction_charge", amountCents: 2302, effectiveOn: "2026-11-22", explanation: { label: "x", text: "", formula: "", inputs: {} } });
  const second = await startCheckout(db, fake.gateway, owner, { policyId, idempotencyKey: crypto.randomUUID() }, origin);
  expect(second.ok && first.ok && second.value.url !== first.value.url).toBe(true);
  expect(fake.expired).toEqual([fake.sessionsCreated[0]]);
  expect(fake.sessions.map((s) => s.amountCents)).toEqual([300000, 302302]);
  const rows = await db.select().from(payments).where(eq(payments.policyId, policyId));
  expect(rows.map((r) => [r.amountCents, r.status, r.failureKind]).sort()).toEqual([[300000, "failed", "replaced"], [302302, "pending", null]].sort());
});

test("if the old checkout was already paid, don't open another one", async () => {
  const { db, owner, policyId } = await setup();
  const fake = fakeGateway({ expireResult: "already_complete" });
  await startCheckout(db, fake.gateway, owner, { policyId, idempotencyKey: crypto.randomUUID() }, origin);
  await db.insert(le).values({ policyId, type: "correction_charge", amountCents: 2302, effectiveOn: "2026-11-22", explanation: { label: "x", text: "", formula: "", inputs: {} } });
  expect(await startCheckout(db, fake.gateway, owner, { policyId, idempotencyKey: crypto.randomUUID() }, origin)).toMatchObject({ ok: false, error: { code: "payment_confirming" } });
  expect(fake.sessions).toHaveLength(1);
});

test("after a declined card, the old checkout is closed before a new one opens (no double payment)", async () => {
  const { db, owner, policyId } = await setup();
  const fake = fakeGateway();
  await startCheckout(db, fake.gateway, owner, { policyId, idempotencyKey: crypto.randomUUID() }, origin);
  await db.update(payments).set({ status: "failed", failureKind: "declined", failureReason: "Your card was declined." }).where(eq(payments.policyId, policyId));
  await startCheckout(db, fake.gateway, owner, { policyId, idempotencyKey: crypto.randomUUID() }, origin);
  expect(fake.expired).toEqual([fake.sessionsCreated[0]]);
  expect(fake.sessions).toHaveLength(2);
});

test("a payment stuck without a checkout page (crash) is retried with the same Stripe key", async () => {
  const { db, owner, policyId } = await setup();
  const [stuck] = await db.insert(payments).values({ policyId, direction: "in", amountCents: 300000, status: "pending", createdAt: new Date(Date.now() - 120_000) }).returning();
  const fake = fakeGateway();
  const r = await startCheckout(db, fake.gateway, owner, { policyId, idempotencyKey: crypto.randomUUID() }, origin);
  expect(r.ok).toBe(true);
  expect(fake.sessions.map((s) => [s.paymentId, s.idempotencyKey])).toEqual([[stuck!.id, `checkout:${stuck!.id}`]]);
});

test("cancelling closes the open payment page; the customer then pays the new amount on a new page", async () => {
  const { db, broker, owner, policyId } = await setup();
  const fake = fakeGateway();
  await startCheckout(db, fake.gateway, owner, { policyId, idempotencyKey: crypto.randomUUID() }, origin);
  // GL $1,800 + Cyber $1,200 from Oct 1; cancelled from Apr 1: 183 unearned days → $902.47 + $601.64 credited.
  const c = await cancelPolicy(db, broker, { policyId, cancelOn: "2027-04-01", reason: "Closed", expectedTotalCreditCents: 90247 + 60164, idempotencyKey: crypto.randomUUID() }, { asOf: "2026-11-01" });
  if (!c.ok) throw new Error(c.error.code);
  await closeOpenCheckouts(db, fake.gateway, policyId, "the policy was cancelled");
  expect(fake.expired).toEqual([fake.sessionsCreated[0]]);
  const [old] = await db.select().from(payments).where(eq(payments.policyId, policyId));
  expect(old).toMatchObject({ status: "failed", failureKind: "replaced", checkoutClosedAt: expect.any(Date) });

  const again = await startCheckout(db, fake.gateway, owner, { policyId, idempotencyKey: crypto.randomUUID() }, origin);
  expect(again.ok).toBe(true);
  expect(fake.sessions.at(-1)!.amountCents).toBe(300000 - 90247 - 60164);
});

test("removing coverage closes the open payment page, saying why, so the customer can't pay for coverage they no longer have", async () => {
  const { db, broker, owner, policyId } = await setup();
  // HNOA $420/yr from Nov 1: 334 of 365 days → $384.33.
  const added = await addEndorsement(db, broker, { policyId, coverageCode: "hnoa", effectiveOn: "2026-11-01", expectedChargeCents: 38433, idempotencyKey: crypto.randomUUID() }, { asOf: "2026-11-01" });
  if (!added.ok) throw new Error(added.error.code);
  const fake = fakeGateway();
  await startCheckout(db, fake.gateway, owner, { policyId, idempotencyKey: crypto.randomUUID() }, origin);
  expect(fake.sessions[0]!.amountCents).toBe(300000 + 38433);

  const charge = (await loadPolicySnapshot(db, policyId))!.entries.find((e) => e.type === "endorsement_charge")!;
  const voided = await voidEndorsement(db, broker, { policyId, coverageLineId: added.value.lineId, reason: "Added by mistake", expectedChargeEntryId: charge.id, idempotencyKey: crypto.randomUUID() }, { asOf: "2026-11-02" });
  if (!voided.ok) throw new Error(voided.error.code);
  await closeOpenCheckouts(db, fake.gateway, policyId, "coverage was removed");
  expect(fake.expired).toEqual([fake.sessionsCreated[0]]);
  const [old] = await db.select().from(payments).where(eq(payments.policyId, policyId));
  expect(old).toMatchObject({ status: "failed", failureKind: "replaced", failureReason: "Closed: coverage was removed, so the amount due changed." });
});
