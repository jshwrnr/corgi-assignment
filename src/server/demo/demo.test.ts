import { eq } from "drizzle-orm";
const DEMO_AS_OF_TEST = "2026-11-22";
import { expect, test } from "vitest";
import { customers, integrationEvents, settings, users } from "@/db/schema";
import { computeBalance } from "@/domain/balance";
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

  const [clock] = await db.select().from(settings).where(eq(settings.id, 1));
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

test("C1: refunding a seeded payment is simulated instead of calling Stripe with a fake id", async () => {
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

test("C1: Brightside (seeded declined card) can pay — the seeded checkout page is closed locally", async () => {
  const { db, broker } = await createTestDb();
  await seedDemo(db, broker);
  const bright = await getPortalByEmail(db, "owner@brightside.test");
  const [u] = await db.select().from(users).where(eq(users.email, "owner@brightside.test"));
  const owner = { userId: u!.id, role: "owner" as const, customerId: u!.customerId, organizationId: null, name: u!.name, email: u!.email };
  const r = await startCheckout(db, withSeedSupport(strictStripe()), owner, { policyId: bright.policies[0]!.snapshot.id, idempotencyKey: crypto.randomUUID() }, { origin: "http://x" });
  expect(r.ok).toBe(true);
});

test("I3/M1: seeded payments carry their seeded dates and don't claim to have gone through Stripe", async () => {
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

test("Reset demo never moves the clock back before another organization's newest entry", async () => {
  const { db, broker } = await createTestDb();
  const { createOrganization } = await import("../services/organizations");
  const { addCustomer } = await import("../services/fixtures");
  const { issuePolicy } = await import("../services/policies");
  const org = await createOrganization(db, broker, { name: "Other Brokerage", idempotencyKey: crypto.randomUUID() });
  if (!org.ok) throw new Error(org.error.code);
  const other = { ...broker, organizationId: org.value.id };
  const customerId = await addCustomer(db, other, "Elsewhere LLC");
  const issued = await issuePolicy(db, other, { customerId, startOn: "2026-12-10", endOn: "2027-12-10", addOns: [], idempotencyKey: crypto.randomUUID() }, { asOf: "2026-12-10" });
  expect(issued.ok).toBe(true);

  expect(await resetDemo(db, broker)).toMatchObject({ ok: true });
  const [clock] = await db.select().from(settings).where(eq(settings.id, 1));
  expect(clock!.asOfOn).toBe("2026-12-10");
  expect(DEMO_AS_OF_TEST < "2026-12-10").toBe(true);
});
