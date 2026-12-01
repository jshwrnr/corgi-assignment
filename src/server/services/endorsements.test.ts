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

import { policyEvents } from "@/db/schema";
import { cancelPolicyForTest } from "./test-cancel";
import { correctEffectiveDate } from "./endorsements";

async function withCyber() {
  const s = await debriefSetup();
  const r = await addEndorsement(s.db, s.broker, add(s.policyId), ctx);
  if (!r.ok) throw new Error(r.error.code);
  const snap = await loadPolicySnapshot(s.db, s.policyId);
  const chargeId = snap!.entries.find((e) => e.type === "endorsement_charge")!.id;
  return { ...s, lineId: r.value.lineId, chargeId };
}

const fix = (policyId: string, lineId: string, expectedChargeEntryId: string, newEffectiveOn: string, expectedNewChargeCents: number, over = {}) => ({
  policyId, coverageLineId: lineId, newEffectiveOn, reason: "Customer's contract started a week earlier", expectedChargeEntryId, expectedNewChargeCents, idempotencyKey: crypto.randomUUID(), ...over,
});
const later = { asOf: "2026-11-22" };

test("debrief: correct to Oct 25 → reversal + new charge, line updated, event recorded", async () => {
  const { db, broker, policyId, lineId, chargeId } = await withCyber();
  const r = await correctEffectiveDate(db, broker, fix(policyId, lineId, chargeId, "2026-10-25", 112110), later);
  if (!r.ok) throw new Error(r.error.code);
  expect(r.value).toMatchObject({ oldChargeCents: 109808, newChargeCents: 112110, netCents: 2302 });
  const snap = await loadPolicySnapshot(db, policyId);
  // Both posted on Nov 22; the reversal carries the recorded start date, the new charge the corrected one.
  expect(snap!.entries.slice(-2).map((e) => [e.type, e.amountCents, e.postedOn, e.coverageEffectiveOn])).toEqual([
    ["correction_reversal", -109808, "2026-11-22", "2026-11-01"], ["correction_charge", 112110, "2026-11-22", "2026-10-25"],
  ]);
  expect(snap!.lines.find((l) => l.id === lineId)!.effectiveOn).toBe("2026-10-25");
  const [ev] = await db.select().from(policyEvents).where(eq(policyEvents.type, "endorsement_corrected"));
  expect(ev).toMatchObject({
    reason: "Customer's contract started a week earlier",
    before: { coverageCode: "cyber", effectiveOn: "2026-11-01", chargeCents: 109808, balanceCents: 289808 },
    after: { coverageCode: "cyber", effectiveOn: "2026-10-25", chargeCents: 112110, netCents: 2302, balanceCents: 292110 },
  });
  expect(computeBalance(snap!.entries).balanceCents).toBe(180000 + 112110);
});

test("correcting twice reverses the latest charge; the old preview is stale", async () => {
  const { db, broker, policyId, lineId, chargeId } = await withCyber();
  await correctEffectiveDate(db, broker, fix(policyId, lineId, chargeId, "2026-10-25", 112110), later);
  const stale = await correctEffectiveDate(db, broker, fix(policyId, lineId, chargeId, "2026-11-08", 107507), later);
  expect(stale).toMatchObject({ ok: false, error: { code: "stale_preview" } });

  const snap = await loadPolicySnapshot(db, policyId);
  const current = snap!.entries.find((e) => e.type === "correction_charge")!.id;
  const r = await correctEffectiveDate(db, broker, fix(policyId, lineId, current, "2026-11-08", 107507), later);
  if (!r.ok) throw new Error(r.error.code);
  expect(r.value).toMatchObject({ oldChargeCents: 112110, newChargeCents: 107507 });
  const after = await loadPolicySnapshot(db, policyId);
  expect(computeBalance(after!.entries).balanceCents).toBe(180000 + 107507);
  expect(after!.entries.filter((e) => e.reversesEntryId === chargeId)).toHaveLength(1);
});

test("a stale new-charge amount is rejected and nothing is written", async () => {
  const { db, broker, policyId, lineId, chargeId } = await withCyber();
  expect(await correctEffectiveDate(db, broker, fix(policyId, lineId, chargeId, "2026-10-25", 999), later)).toMatchObject({ ok: false, error: { code: "stale_preview" } });
  expect((await loadPolicySnapshot(db, policyId))!.entries).toHaveLength(2);
});

test("correction guards", async () => {
  const { db, broker, customerId, policyId, lineId, chargeId } = await withCyber();
  expect(await correctEffectiveDate(db, broker, fix(policyId, lineId, chargeId, "2026-10-25", 112110, { reason: "no" }), later)).toMatchObject({ ok: false, error: { code: "invalid_input" } });
  expect(await correctEffectiveDate(db, ownerOf(broker, customerId), fix(policyId, lineId, chargeId, "2026-10-25", 112110), later)).toMatchObject({ ok: false, error: { code: "forbidden" } });
  const snap = await loadPolicySnapshot(db, policyId);
  const gl = snap!.lines.find((l) => l.coverageCode === "gl")!;
  const glCharge = snap!.entries.find((e) => e.coverageLineId === gl.id)!.id;
  expect(await correctEffectiveDate(db, broker, fix(policyId, gl.id, glCharge, "2026-10-15", 0), later)).toMatchObject({ ok: false, error: { code: "cannot_correct_base" } });
  await cancelPolicyForTest(db, policyId);
  expect(await correctEffectiveDate(db, broker, fix(policyId, lineId, chargeId, "2026-10-25", 112110), later)).toMatchObject({ ok: false, error: { code: "policy_cancelled" } });
});

import { voidEndorsement } from "./endorsements";

const remove = (policyId: string, lineId: string, expectedChargeEntryId: string, over = {}) => ({
  policyId, coverageLineId: lineId, reason: "Customer never asked for cyber", expectedChargeEntryId, idempotencyKey: crypto.randomUUID(), ...over,
});

test("void reverses the charge in force and marks the line removed", async () => {
  const { db, broker, policyId, lineId, chargeId } = await withCyber();
  const r = await voidEndorsement(db, broker, remove(policyId, lineId, chargeId), later);
  expect(r).toEqual({ ok: true, value: { reversedChargeCents: 109808 } });
  const snap = await loadPolicySnapshot(db, policyId);
  expect(snap!.lines.find((l) => l.id === lineId)!.status).toBe("voided");
  expect(snap!.entries.at(-1)).toMatchObject({ type: "void_reversal", amountCents: -109808, reversesEntryId: chargeId });
  expect(computeBalance(snap!.entries).balanceCents).toBe(180000);
  const [ev] = await db.select().from(policyEvents).where(eq(policyEvents.type, "endorsement_voided"));
  expect(ev).toMatchObject({ reason: "Customer never asked for cyber", before: { coverageCode: "cyber", chargeCents: 109808 } });
});

test("after a void the same coverage can be added again; voiding twice is refused", async () => {
  const { db, broker, policyId, lineId, chargeId } = await withCyber();
  await voidEndorsement(db, broker, remove(policyId, lineId, chargeId), later);
  expect(await voidEndorsement(db, broker, remove(policyId, lineId, chargeId), later)).toMatchObject({ ok: false, error: { code: "already_voided" } });
  const again = await addEndorsement(db, broker, add(policyId, { effectiveOn: "2026-12-01", expectedChargeCents: 99945 }), later);
  expect(again.ok).toBe(true);
});

test("void guards", async () => {
  const { db, broker, customerId, policyId, lineId, chargeId } = await withCyber();
  expect(await voidEndorsement(db, broker, remove(policyId, lineId, crypto.randomUUID()), later)).toMatchObject({ ok: false, error: { code: "stale_preview" } });
  expect(await voidEndorsement(db, broker, remove(policyId, lineId, chargeId, { reason: "x" }), later)).toMatchObject({ ok: false, error: { code: "invalid_input" } });
  expect(await voidEndorsement(db, ownerOf(broker, customerId), remove(policyId, lineId, chargeId), later)).toMatchObject({ ok: false, error: { code: "forbidden" } });
  const snap = await loadPolicySnapshot(db, policyId);
  const gl = snap!.lines.find((l) => l.coverageCode === "gl")!;
  expect(await voidEndorsement(db, broker, remove(policyId, gl.id, chargeId), later)).toMatchObject({ ok: false, error: { code: "cannot_void_base" } });
});
