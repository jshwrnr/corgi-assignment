import { expect, test } from "vitest";
import { loadPolicySnapshot } from "./ledger/snapshot";
import { createCustomer } from "./services/customers";
import { addEndorsement } from "./services/endorsements";
import { addCustomer } from "./services/fixtures";
import { issuePolicy } from "./services/policies";
import { createTestDb } from "./test-db";

async function twoPolicies() {
  const { db, broker } = await createTestDb();
  const issue = async (name: string) => {
    const customerId = await addCustomer(db, broker, name);
    const r = await issuePolicy(db, broker, { customerId, startOn: "2026-10-01", endOn: "2027-10-01", addOns: [], idempotencyKey: crypto.randomUUID() }, { asOf: "2026-10-01" });
    if (!r.ok) throw new Error(r.error.code);
    return r.value.policyId;
  };
  return { db, broker, a: await issue("Alpha Co"), b: await issue("Beta Co") };
}

const cyber = (policyId: string, idempotencyKey: string) => ({ policyId, coverageCode: "cyber" as const, effectiveOn: "2026-11-01", expectedChargeCents: 109808, idempotencyKey });

test("a key reused on another policy runs the change there instead of replaying the first policy's result", async () => {
  const { db, broker, a, b } = await twoPolicies();
  const key = crypto.randomUUID();
  const first = await addEndorsement(db, broker, cyber(a, key), { asOf: "2026-11-01" });
  const second = await addEndorsement(db, broker, cyber(b, key), { asOf: "2026-11-01" });
  expect(first.ok && second.ok).toBe(true);
  if (!first.ok || !second.ok) return;
  expect(second.value.lineId).not.toBe(first.value.lineId);
  const snapB = await loadPolicySnapshot(db, b);
  expect(snapB!.lines.some((l) => l.id === second.value.lineId)).toBe(true);
});

test("a key from a different action is never replayed as this action's result", async () => {
  const { db, broker, a } = await twoPolicies();
  const key = crypto.randomUUID();
  const created = await createCustomer(db, broker, { businessName: "Gamma Co", contactName: "Gil Gamma", email: "gamma@test.test", idempotencyKey: key });
  expect(created.ok).toBe(true);
  const added = await addEndorsement(db, broker, cyber(a, key), { asOf: "2026-11-01" });
  if (!added.ok) throw new Error(added.error.code);
  expect(added.value.chargeCents).toBe(109808);
  expect(typeof added.value.lineId).toBe("string");
});

test("another user's key is never replayed for them", async () => {
  const { db, broker, a } = await twoPolicies();
  const key = crypto.randomUUID();
  const first = await addEndorsement(db, broker, cyber(a, key), { asOf: "2026-11-01" });
  expect(first.ok).toBe(true);
  // Same key, same policy, but a different broker of the same organization: a fresh request, not a replay.
  const other = { ...broker, userId: crypto.randomUUID() };
  const second = await addEndorsement(db, other, cyber(a, key), { asOf: "2026-11-01" });
  // Cyber is already on the policy, so a real second run is refused; a replay would have returned ok.
  expect(second.ok).toBe(false);
});
