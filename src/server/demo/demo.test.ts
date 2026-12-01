import { eq } from "drizzle-orm";
const DEMO_AS_OF_TEST = "2026-11-22";
import { expect, test } from "vitest";
import { customers, integrationEvents, organizations, users } from "@/db/schema";
import { computeBalance } from "@/domain/balance";
import { DEMO_ORGANIZATION } from "@/lib/demo-accounts";
import { verifyPassword } from "../auth/password";
import { createTestDb } from "../test-db";
import { getPortalByEmail } from "./test-lookup";
import { resetDemo, seedDemo } from "./seed-scenario";
import { sessionStillValid } from "../auth/session-check";

test("seeds the three demo cases through the real services", async () => {
  const { db, broker } = await createTestDb();
  await seedDemo(db, broker);

  const maple = await getPortalByEmail(db, "owner@mapleandrye.test");
  const v = maple.policies[0]!;
  expect(v.snapshot.lines.map((l) => [l.coverageCode, l.effectiveOn])).toEqual([["gl", "2026-10-01"], ["cyber", "2026-11-01"]]);
  expect(computeBalance(v.snapshot.entries).balanceCents).toBe(0);
  expect(v.payments.filter((p) => p.status === "succeeded").map((p) => p.amountCents)).toEqual([109808, 180000]);

  const brightside = await getPortalByEmail(db, "owner@brightside.test");
  expect(computeBalance(brightside.policies[0]!.snapshot.entries).balanceCents).toBe(180000);
  expect(brightside.policies[0]!.payments[0]).toMatchObject({ status: "failed", failureReason: "Your card was declined." });

  const harbor = await getPortalByEmail(db, "owner@harborpoint.test");
  expect(harbor.policies[0]!.snapshot.status).toBe("cancelled");
  expect(computeBalance(harbor.policies[0]!.snapshot.entries).balanceCents).toBe(0);
  expect(harbor.policies[0]!.payments.some((p) => p.direction === "out" && p.status === "succeeded")).toBe(true);

  const [clock] = await db.select().from(organizations).where(eq(organizations.id, DEMO_ORGANIZATION.id));
  expect(clock!.asOfOn).toBe("2026-11-22");
  const [owner] = await db.select().from(users).where(eq(users.email, "owner@mapleandrye.test"));
  expect(await verifyPassword("demo-owner-2026", owner!.passwordHash)).toBe(true);
});

test("Reset demo twice gives the same clean state and keeps the integration log", async () => {
  const { db, broker } = await createTestDb();
  await seedDemo(db, broker);
  await db.insert(integrationEvents).values({ provider: "resend", eventId: "msg_keep", type: "email.sent", payload: {} });
  const owners = async () => (await db.select().from(users).where(eq(users.role, "owner"))).length;
  for (let i = 0; i < 2; i++) {
    const r = await resetDemo(db, broker);
    expect(r.ok).toBe(true);
    expect((await db.select().from(customers)).map((c) => c.businessName).sort()).toEqual(["Brightside Coffee Co.", "Harbor Point Studio", "Maple & Rye Bakery LLC"]);
    expect(await owners()).toBe(3);
  }
  expect((await db.select().from(integrationEvents).where(eq(integrationEvents.eventId, "msg_keep"))).length).toBe(1);
  expect(await resetDemo(db, { ...broker, role: "owner", customerId: "x" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
});

test("a session for a user removed by Reset demo is no longer valid", async () => {
  const { db, broker } = await createTestDb();
  await seedDemo(db, broker);
  const [owner] = await db.select().from(users).where(eq(users.email, "owner@mapleandrye.test"));
  const session = { userId: owner!.id, role: "owner" as const, customerId: owner!.customerId, organizationId: null, name: owner!.name, email: owner!.email };
  expect(await sessionStillValid(db, session)).toBe(true);
  await resetDemo(db, broker);
  expect(await sessionStillValid(db, session)).toBe(false);
  expect(await sessionStillValid(db, broker)).toBe(true);
});

import { and } from "drizzle-orm";
import { payments, policies } from "@/db/schema";
import { loadPolicySnapshot } from "../ledger/snapshot";
import { startCheckout } from "../services/checkout";
import { correctEffectiveDate } from "../services/endorsements";
import { refundCredit } from "../services/refunds";
import { fakeGateway } from "../stripe/fake-gateway";
import type { PaymentsGateway } from "../stripe/gateway";
import { withSeedSupport } from "../stripe/seed-gateway";

/** Like real Stripe: unknown (seeded) ids are rejected. */
function strictStripe(): PaymentsGateway {
  const fake = fakeGateway().gateway;
  return {
    createCheckoutSession: fake.createCheckoutSession,
    async expireCheckoutSession(id) {
      if (id.includes("_seed_")) throw new Error("No such checkout.session");
      return fake.expireCheckoutSession(id);
    },
    async createRefund(a) {
      if (a.paymentIntentId.includes("_seed_")) throw new Error("No such payment_intent");
      return fake.createRefund(a);
    },
  };
}

test("refunding a seeded payment is simulated instead of calling Stripe with a fake id", async () => {
  const { db, broker } = await createTestDb();
  await seedDemo(db, broker);
  const maple = await getPortalByEmail(db, "owner@mapleandrye.test");
  const v = maple.policies[0]!;
  const cyber = v.snapshot.lines.find((l) => l.coverageCode === "cyber")!;
  const charge = v.snapshot.entries.find((e) => e.type === "endorsement_charge")!;
  const fixed = await correctEffectiveDate(db, broker, { policyId: v.snapshot.id, coverageLineId: cyber.id, newEffectiveOn: "2026-11-08", reason: "Started a week later", expectedChargeEntryId: charge.id, expectedNewChargeCents: 107507, idempotencyKey: crypto.randomUUID() }, { asOf: DEMO_AS_OF_TEST });
  expect(fixed.ok).toBe(true);
  const r = await refundCredit(db, withSeedSupport(strictStripe()), broker, { policyId: v.snapshot.id, expectedCreditCents: 2301, idempotencyKey: crypto.randomUUID() }, { asOf: DEMO_AS_OF_TEST });
  expect(r).toMatchObject({ ok: true, value: { refundedCents: 2301, parts: [{ status: "succeeded" }] } });
  expect(computeBalance((await loadPolicySnapshot(db, v.snapshot.id))!.entries).balanceCents).toBe(0);
});

test("Brightside (seeded declined card) can pay — the seeded checkout page is closed locally", async () => {
  const { db, broker } = await createTestDb();
  await seedDemo(db, broker);
  const bright = await getPortalByEmail(db, "owner@brightside.test");
  const [u] = await db.select().from(users).where(eq(users.email, "owner@brightside.test"));
  const owner = { userId: u!.id, role: "owner" as const, customerId: u!.customerId, organizationId: null, name: u!.name, email: u!.email };
  const r = await startCheckout(db, withSeedSupport(strictStripe()), owner, { policyId: bright.policies[0]!.snapshot.id, idempotencyKey: crypto.randomUUID() }, { origin: "http://x" });
  expect(r.ok).toBe(true);
});

test("seeded payments carry their seeded dates and don't claim to have gone through Stripe", async () => {
  const { db, broker } = await createTestDb();
  await seedDemo(db, broker);
  const maple = await getPortalByEmail(db, "owner@mapleandrye.test");
  const paid = maple.policies[0]!.payments.filter((p) => p.status === "succeeded").map((p) => p.createdAt.slice(0, 10)).sort();
  expect(paid).toEqual(["2026-10-01", "2026-11-01"]);
  const entry = maple.policies[0]!.snapshot.entries.find((e) => e.type === "payment")!;
  expect(entry.explanation.text).toMatch(/^You paid \$[\d,]+\.\d{2} by card\.$/);
  expect((await db.select().from(policies)).length).toBe(3);
  expect((await db.select().from(payments).where(and(eq(payments.direction, "in")))).length).toBeGreaterThan(0);
});

test("Reset demo puts the demo clock back to the debrief date, whatever another organization did with theirs", async () => {
  const { db, broker } = await createTestDb();
  const { createOrganization } = await import("../services/organizations");
  const { addCustomer } = await import("../services/fixtures");
  const { issuePolicy } = await import("../services/policies");
  const { setAsOfDate } = await import("../services/settings");
  const org = await createOrganization(db, broker, { name: "Other Brokerage", idempotencyKey: crypto.randomUUID() });
  if (!org.ok) throw new Error(org.error.code);
  const other = { ...broker, organizationId: org.value.id };
  expect((await setAsOfDate(db, other, { asOfOn: "2027-06-01" }, { today: "2026-11-30" })).ok).toBe(true);
  const customerId = await addCustomer(db, other, "Elsewhere LLC");
  const issued = await issuePolicy(db, other, { customerId, startOn: "2027-06-01", endOn: "2028-06-01", addOns: [], idempotencyKey: crypto.randomUUID() }, { asOf: "2027-06-01" });
  expect(issued.ok).toBe(true);

  expect(await resetDemo(db, broker)).toMatchObject({ ok: true });
  const clocks = await db.select({ id: organizations.id, asOfOn: organizations.asOfOn }).from(organizations);
  expect(clocks.find((c) => c.id === DEMO_ORGANIZATION.id)!.asOfOn).toBe(DEMO_AS_OF_TEST);
  expect(clocks.find((c) => c.id === org.value.id)!.asOfOn).toBe("2027-06-01");
});

test("Reset demo waits while real money is still moving, so a late Stripe webhook always finds its payment", async () => {
  const { db, broker } = await createTestDb();
  await seedDemo(db, broker);
  const brightside = await getPortalByEmail(db, "owner@brightside.test");
  const policyId = brightside.policies[0]!.snapshot.id;
  // A reviewer paid by bank debit: Stripe has it, but it takes days to clear.
  const [debit] = await db.insert(payments).values({ policyId, direction: "in", amountCents: 180000, status: "processing", stripePaymentIntentId: "pi_real_ach" }).returning();
  expect(await resetDemo(db, broker)).toMatchObject({ ok: false, error: { code: "payment_in_flight" } });
  expect((await db.select().from(payments).where(eq(payments.id, debit!.id))).length).toBe(1);

  await db.update(payments).set({ status: "failed" }).where(eq(payments.id, debit!.id));
  expect(await resetDemo(db, broker)).toMatchObject({ ok: true });
});
