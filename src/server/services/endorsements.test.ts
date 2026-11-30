import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { coverageLines, ledgerEntries } from "@/db/schema";
import { computeBalance } from "@/domain/balance";
import { createTestDb } from "../test-db";
import { loadPolicySnapshot } from "../ledger/snapshot";
import { addEndorsement } from "./endorsements";
import { addCustomer, ownerOf } from "./fixtures";
import { issuePolicy } from "./policies";

export async function debriefSetup() {
  const { db, broker } = await createTestDb();
  const customerId = await addCustomer(db, broker);
  const r = await issuePolicy(db, broker, { customerId, startOn: "2026-10-01", endOn: "2027-10-01", addOns: [], idempotencyKey: crypto.randomUUID() }, { asOf: "2026-10-01" });
  if (!r.ok) throw new Error(r.error.code);
  return { db, broker, customerId, policyId: r.value.policyId };
}

const add = (policyId: string, over: Partial<Parameters<typeof addEndorsement>[2]> = {}) => ({
  policyId, coverageCode: "cyber" as const, effectiveOn: "2026-11-01", expectedChargeCents: 109808, idempotencyKey: crypto.randomUUID(), ...over,
});
const ctx = { asOf: "2026-11-01" };

test("adds cyber effective Nov 1 for $1,098.08", async () => {
  const { db, broker, policyId } = await debriefSetup();
  const r = await addEndorsement(db, broker, add(policyId), ctx);
  if (!r.ok) throw new Error(r.error.code);
  expect(r.value.chargeCents).toBe(109808);
  const snap = await loadPolicySnapshot(db, policyId);
  const line = snap!.lines.find((l) => l.id === r.value.lineId)!;
  expect(line).toMatchObject({ coverageCode: "cyber", effectiveOn: "2026-11-01", status: "active", source: "endorsement", annualPremiumCents: 120000 });
  expect(computeBalance(snap!.entries).balanceCents).toBe(180000 + 109808);
});

test("same idempotency key posts once", async () => {
  const { db, broker, policyId } = await debriefSetup();
  const input = add(policyId);
  const a = await addEndorsement(db, broker, input, ctx);
  const b = await addEndorsement(db, broker, input, ctx);
  expect(b).toEqual(a);
  expect(await db.select().from(ledgerEntries).where(eq(ledgerEntries.type, "endorsement_charge"))).toHaveLength(1);
});

test("guards", async () => {
  const { db, broker, customerId, policyId } = await debriefSetup();
  await addEndorsement(db, broker, add(policyId), ctx);
  expect(await addEndorsement(db, broker, add(policyId), ctx)).toMatchObject({ ok: false, error: { code: "coverage_already_active" } });
  expect(await addEndorsement(db, broker, add(policyId, { coverageCode: "hnoa", effectiveOn: "2027-10-01" }), ctx)).toMatchObject({ ok: false, error: { code: "outside_term" } });
  expect(await addEndorsement(db, broker, add(policyId, { coverageCode: "gl" as never }), ctx)).toMatchObject({ ok: false, error: { code: "invalid_input" } });
  expect(await addEndorsement(db, ownerOf(broker, customerId), add(policyId, { coverageCode: "hnoa" }), ctx)).toMatchObject({ ok: false, error: { code: "forbidden" } });
  expect(await addEndorsement(db, broker, add(crypto.randomUUID(), { coverageCode: "hnoa" }), ctx)).toMatchObject({ ok: false, error: { code: "policy_not_found" } });
});

test("a stale preview is rejected and nothing is written", async () => {
  const { db, broker, policyId } = await debriefSetup();
  const r = await addEndorsement(db, broker, add(policyId, { expectedChargeCents: 100000 }), ctx);
  expect(r).toMatchObject({ ok: false, error: { code: "stale_preview" } });
  expect(await db.select().from(coverageLines).where(eq(coverageLines.coverageCode, "cyber"))).toHaveLength(0);
});
