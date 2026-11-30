import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { payments } from "@/db/schema";
import { fakeGateway } from "../stripe/fake-gateway";
import { createTestDb } from "../test-db";
import { startCheckout } from "./checkout";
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
  expect(fake.sessions[0]).toMatchObject({ amountCents: 300000, policyId, successUrl: "http://localhost:3000/portal/billing?checkout=success", cancelUrl: "http://localhost:3000/portal/billing?checkout=cancelled" });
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
