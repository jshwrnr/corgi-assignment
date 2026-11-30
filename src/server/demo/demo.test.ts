import { eq } from "drizzle-orm";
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
  const session = { userId: owner!.id, role: "owner" as const, customerId: owner!.customerId, name: owner!.name, email: owner!.email };
  expect(await sessionStillValid(db, session)).toBe(true);
  await resetDemo(db, broker);
  expect(await sessionStillValid(db, session)).toBe(false);
  expect(await sessionStillValid(db, broker)).toBe(true);
});
