import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { policies, policyEvents } from "@/db/schema";
import { computeBalance } from "@/domain/balance";
import { loadPolicySnapshot } from "../ledger/snapshot";
import { createTestDb } from "../test-db";
import { cancelPolicy } from "./cancellation";
import { addEndorsement, correctEffectiveDate, voidEndorsement } from "./endorsements";
import { addCustomer, ownerOf } from "./fixtures";
import { issuePolicy } from "./policies";

async function correctedDebrief() {
  const { db, broker } = await createTestDb();
  const customerId = await addCustomer(db, broker);
  const issued = await issuePolicy(db, broker, { customerId, startOn: "2026-10-01", endOn: "2027-10-01", addOns: [], idempotencyKey: crypto.randomUUID() }, { asOf: "2026-10-01" });
  if (!issued.ok) throw new Error(issued.error.code);
  const policyId = issued.value.policyId;
  const added = await addEndorsement(db, broker, { policyId, coverageCode: "cyber", effectiveOn: "2026-11-01", expectedChargeCents: 109808, idempotencyKey: crypto.randomUUID() }, { asOf: "2026-11-01" });
  if (!added.ok) throw new Error(added.error.code);
  const snap = await loadPolicySnapshot(db, policyId);
  const chargeId = snap!.entries.find((e) => e.type === "endorsement_charge")!.id;
  const fixed = await correctEffectiveDate(db, broker, { policyId, coverageLineId: added.value.lineId, newEffectiveOn: "2026-10-25", reason: "Started a week earlier", expectedChargeEntryId: chargeId, expectedNewChargeCents: 112110, idempotencyKey: crypto.randomUUID() }, { asOf: "2026-11-22" });
  if (!fixed.ok) throw new Error(fixed.error.code);
  return { db, broker, customerId, policyId, lineId: added.value.lineId };
}

const cancel = (policyId: string, over = {}) => ({
  policyId, cancelOn: "2027-04-01", reason: "Business closed its second location", expectedTotalCreditCents: 150411, idempotencyKey: crypto.randomUUID(), ...over,
});
const ctx = { asOf: "2027-04-01" };

test("pro-rata credits for each coverage; policy marked cancelled", async () => {
  const { db, broker, policyId } = await correctedDebrief();
  const r = await cancelPolicy(db, broker, cancel(policyId), ctx);
  if (!r.ok) throw new Error(r.error.code);
  expect(r.value.lines.map((l) => [l.coverageCode, l.creditCents])).toEqual([["gl", 90247], ["cyber", 60164]]);
  // Nothing was paid yet, so the earned premium is still due (and there's nothing to refund).
  expect(r.value).toMatchObject({ totalCreditCents: 150411, balanceBeforeCents: 292110, balanceAfterCents: 141699, amountDueCents: 141699, refundDueCents: 0 });
  const [p] = await db.select().from(policies).where(eq(policies.id, policyId));
  expect(p).toMatchObject({ status: "cancelled", cancelledOn: "2027-04-01" });
  const snap = await loadPolicySnapshot(db, policyId);
  expect(snap!.entries.slice(-2).map((e) => [e.type, e.amountCents])).toEqual([["cancellation_credit", -90247], ["cancellation_credit", -60164]]);
  expect(computeBalance(snap!.entries).balanceCents).toBe(141699);
  const [ev] = await db.select().from(policyEvents).where(eq(policyEvents.type, "policy_cancelled"));
  expect(ev).toMatchObject({ reason: "Business closed its second location", after: { cancelOn: "2027-04-01", totalCreditCents: 150411 } });
});

test("after cancellation nothing else can change", async () => {
  const { db, broker, policyId, lineId } = await correctedDebrief();
  await cancelPolicy(db, broker, cancel(policyId), ctx);
  expect(await cancelPolicy(db, broker, cancel(policyId), ctx)).toMatchObject({ ok: false, error: { code: "policy_cancelled" } });
  expect(await addEndorsement(db, broker, { policyId, coverageCode: "hnoa", effectiveOn: "2026-12-01", expectedChargeCents: 0, idempotencyKey: crypto.randomUUID() }, ctx)).toMatchObject({ ok: false, error: { code: "policy_cancelled" } });
  expect(await voidEndorsement(db, broker, { policyId, coverageLineId: lineId, reason: "Added by mistake", expectedChargeEntryId: crypto.randomUUID(), idempotencyKey: crypto.randomUUID() }, ctx)).toMatchObject({ ok: false, error: { code: "policy_cancelled" } });
});

test("cancellation guards", async () => {
  const { db, broker, customerId, policyId } = await correctedDebrief();
  expect(await cancelPolicy(db, broker, cancel(policyId, { expectedTotalCreditCents: 1 }), ctx)).toMatchObject({ ok: false, error: { code: "stale_preview" } });
  expect(await cancelPolicy(db, broker, cancel(policyId, { cancelOn: "2027-10-01" }), ctx)).toMatchObject({ ok: false, error: { code: "outside_term" } });
  expect(await cancelPolicy(db, broker, cancel(policyId, { reason: "no" }), ctx)).toMatchObject({ ok: false, error: { code: "invalid_input" } });
  expect(await cancelPolicy(db, ownerOf(broker, customerId), cancel(policyId), ctx)).toMatchObject({ ok: false, error: { code: "forbidden" } });
  const [p] = await db.select().from(policies).where(eq(policies.id, policyId));
  expect(p!.status).toBe("active");
});
