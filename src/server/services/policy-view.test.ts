import { expect, test } from "vitest";
import { createTestDb } from "../test-db";
import { addCustomer, ownerOf } from "./fixtures";
import { getPolicyView } from "./policy-view";
import { issuePolicy } from "./policies";

async function setup() {
  const { db, broker } = await createTestDb();
  const mine = await addCustomer(db, broker, "Mine Co");
  const other = await addCustomer(db, broker, "Other Co");
  const r = await issuePolicy(db, broker, { customerId: mine, startOn: "2026-10-01", endOn: "2027-10-01", addOns: ["cyber"], idempotencyKey: crypto.randomUUID() }, { asOf: "2026-10-01" });
  if (!r.ok) throw new Error(r.error.code);
  return { db, broker, mine, other, policyId: r.value.policyId };
}

test("broker sees the policy with customer, events, balance and current line values", async () => {
  const { db, broker, policyId } = await setup();
  const v = await getPolicyView(db, broker, policyId);
  expect(v).not.toBeNull();
  expect(v!.customer.businessName).toBe("Mine Co");
  expect(v!.balance.amountDueCents).toBe(300000);
  expect(v!.events.map((e) => [e.type, e.actorName])).toEqual([["policy_issued", "Test Broker"]]);
  const cyber = v!.snapshot.lines.find((l) => l.coverageCode === "cyber")!;
  expect(v!.lineCurrent[cyber.id]).toEqual({ effectiveOn: "2026-10-01", chargeCents: 120000, chargeEntryId: expect.any(String) });
});

test("owners see only their own policies", async () => {
  const { db, broker, mine, other, policyId } = await setup();
  expect(await getPolicyView(db, ownerOf(broker, mine), policyId)).not.toBeNull();
  expect(await getPolicyView(db, ownerOf(broker, other), policyId)).toBeNull();
});

test("unknown or malformed ids return null", async () => {
  const { db, broker } = await setup();
  expect(await getPolicyView(db, broker, crypto.randomUUID())).toBeNull();
  expect(await getPolicyView(db, broker, "not-a-uuid")).toBeNull();
});

import { payments } from "@/db/schema";

test("payments on the policy are listed newest first with their status", async () => {
  const { db, broker, policyId } = await setup();
  await db.insert(payments).values([
    { policyId, direction: "in", amountCents: 300000, status: "failed", failureReason: "Your card was declined.", createdAt: new Date("2026-10-02T10:00:00Z") },
    { policyId, direction: "in", amountCents: 300000, status: "processing", createdAt: new Date("2026-10-03T10:00:00Z") },
  ]);
  const v = await getPolicyView(db, broker, policyId);
  expect(v!.payments.map((p) => [p.status, p.failureReason])).toEqual([["processing", null], ["failed", "Your card was declined."]]);
});

test("history is newest first, even for events written in one transaction (same created_at)", async () => {
  const { db, broker, policyId } = await setup();
  const { postChange } = await import("../ledger/post");
  await db.transaction(async (tx) => {
    for (const type of ["payment_failed", "payment_succeeded", "refund_succeeded"] as const) {
      await postChange(tx, { policyId, actorId: null, asOf: "2026-10-02", event: { type }, drafts: [] });
    }
  });
  const v = await getPolicyView(db, broker, policyId);
  expect(v!.events.map((e) => e.type)).toEqual(["refund_succeeded", "payment_succeeded", "payment_failed", "policy_issued"]);
});
