import { expect, test } from "vitest";
import { computeBalance } from "@/domain/balance";
import { planEffectiveDateCorrection } from "@/domain/correction";
import { planIssuance } from "@/domain/issuance";
import { eq } from "drizzle-orm";
import { coverageLines, customers, ledgerEntries, policies } from "@/db/schema";
import { err, ok } from "@/domain/result";
import { withIdempotency } from "../idempotency";
import { createTestDb } from "../test-db";
import { postChange } from "./post";
import { loadPolicySnapshot } from "./snapshot";

async function seedPolicy() {
  const { db, broker } = await createTestDb();
  const [c] = await db.insert(customers).values({ organizationId: broker.organizationId!, businessName: "Test Co", contactName: "T", email: "t@test.test" }).returning();
  const [p] = await db.insert(policies).values({ customerId: c!.id, policyNumber: "PL-T-1", startOn: "2026-10-01", endOn: "2027-10-01" }).returning();
  const [gl, cy] = await db.insert(coverageLines).values([
    { policyId: p!.id, coverageCode: "gl", annualPremiumCents: 180000, effectiveOn: "2026-10-01", source: "issuance" },
    { policyId: p!.id, coverageCode: "cyber", annualPremiumCents: 120000, effectiveOn: "2026-11-01", source: "endorsement" },
  ]).returning();
  return { db, broker, policyId: p!.id, glId: gl!.id, cyId: cy!.id };
}

test("posts entries with their event, loads them back in order, balance matches", async () => {
  const { db, broker, policyId, glId, cyId } = await seedPolicy();
  const issued = planIssuance({ startOn: "2026-10-01", endOn: "2027-10-01", lines: [{ coverageLineId: glId, coverageCode: "gl", annualPremiumCents: 180000 }] });
  if (!issued.ok) throw new Error(issued.error.code);
  await db.transaction((tx) => postChange(tx, { policyId, actorId: broker.userId, asOf: "2026-10-01", event: { type: "policy_issued" }, drafts: issued.value.entries }));

  // Endorsement charge for cyber, then a correction (reversal + charge in one transaction).
  const { planEndorsement } = await import("@/domain/endorsement");
  const s1 = await loadPolicySnapshot(db, policyId);
  const endorsed = planEndorsement({ ...s1!, lines: s1!.lines.filter((l) => l.id === glId) }, { coverageLineId: cyId, coverageCode: "cyber", annualPremiumCents: 120000, effectiveOn: "2026-11-01" });
  if (!endorsed.ok) throw new Error(endorsed.error.code);
  await db.transaction((tx) => postChange(tx, { policyId, actorId: broker.userId, asOf: "2026-11-01", event: { type: "endorsement_added" }, drafts: endorsed.value.entries }));

  const s2 = await loadPolicySnapshot(db, policyId);
  const corr = planEffectiveDateCorrection(s2!, { coverageLineId: cyId, newEffectiveOn: "2026-10-25" });
  if (!corr.ok) throw new Error(corr.error.code);
  const posted = await db.transaction((tx) =>
    postChange(tx, { policyId, actorId: broker.userId, asOf: "2026-11-22", event: { type: "endorsement_corrected", reason: "Started a week earlier" }, drafts: corr.value.entries }),
  );

  const s3 = await loadPolicySnapshot(db, policyId);
  expect(s3!.entries.map((e) => [e.type, e.amountCents])).toEqual([
    ["premium_charge", 180000], ["endorsement_charge", 109808], ["correction_reversal", -109808], ["correction_charge", 112110],
  ]);
  const last2 = s3!.entries.slice(-2);
  expect(last2.every((e) => e.policyEventId === posted.eventId && e.postedOn === "2026-11-22")).toBe(true);
  expect(last2[0]!.seq).toBeLessThan(last2[1]!.seq);
  expect(s3!.lines.map((l) => l.coverageCode).sort()).toEqual(["cyber", "gl"]);
  expect(computeBalance(s3!.entries).balanceCents).toBe(180000 + 112110);
});

test("loadPolicySnapshot returns null for an unknown policy", async () => {
  const { db } = await createTestDb();
  expect(await loadPolicySnapshot(db, "00000000-0000-0000-0000-000000000000")).toBeNull();
});

test("withIdempotency runs once per key and returns the stored result", async () => {
  const { db } = await createTestDb();
  let runs = 0;
  const run = async () => { runs++; return ok({ n: runs }); };
  const a = await db.transaction((tx) => withIdempotency(tx, { key: "11111111-1111-4111-8111-111111111111", action: "test", scope: "u" }, run));
  const b = await db.transaction((tx) => withIdempotency(tx, { key: "11111111-1111-4111-8111-111111111111", action: "test", scope: "u" }, run));
  expect(runs).toBe(1);
  expect(b).toEqual(a);
});

test("a failed run releases the key", async () => {
  const { db } = await createTestDb();
  const key = "22222222-2222-4222-8222-222222222222";
  const first = await db.transaction((tx) => withIdempotency(tx, { key, action: "test", scope: "u" }, async () => err("nope", "failed")));
  expect(first.ok).toBe(false);
  const second = await db.transaction((tx) => withIdempotency(tx, { key, action: "test", scope: "u" }, async () => ok({ done: true })));
  expect(second).toEqual({ ok: true, value: { done: true } });
});

test("the database refuses to change or delete ledger entries, even when the code tries", async () => {
  const { db, broker, policyId, glId } = await seedPolicy();
  const issued = planIssuance({ startOn: "2026-10-01", endOn: "2027-10-01", lines: [{ coverageLineId: glId, coverageCode: "gl", annualPremiumCents: 180000 }] });
  if (!issued.ok) throw new Error(issued.error.code);
  await db.transaction((tx) => postChange(tx, { policyId, actorId: broker.userId, asOf: "2026-10-01", event: { type: "policy_issued" }, drafts: issued.value.entries }));

  await expect(db.update(ledgerEntries).set({ amountCents: 1 }).where(eq(ledgerEntries.policyId, policyId))).rejects.toMatchObject({ cause: { message: expect.stringMatching(/append-only/) } });
  await expect(db.delete(ledgerEntries).where(eq(ledgerEntries.policyId, policyId))).rejects.toMatchObject({ cause: { message: expect.stringMatching(/append-only/) } });
  // Deleting the policy would take its entries with it: refused too.
  await expect(db.delete(policies).where(eq(policies.id, policyId))).rejects.toThrow();
  expect((await loadPolicySnapshot(db, policyId))!.entries.map((e) => e.amountCents)).toEqual([180000]);
});
