import { expect, test } from "vitest";
import { createTestDb } from "../test-db";
import { addCustomer, ownerOf } from "./fixtures";
import { issuePolicy } from "./policies";
import { getCustomerPortal } from "./portal";

async function setup() {
  const { db, broker } = await createTestDb();
  const mine = await addCustomer(db, broker, "Mine Co");
  const other = await addCustomer(db, broker, "Other Co");
  for (const start of ["2025-10-01", "2026-10-01"]) {
    const r = await issuePolicy(db, broker, { customerId: mine, startOn: start, endOn: `${Number(start.slice(0, 4)) + 1}-10-01`, addOns: [], idempotencyKey: crypto.randomUUID() }, { asOf: start });
    if (!r.ok) throw new Error(r.error.code);
  }
  return { db, broker, mine, other };
}

test("owner sees their own business with policies newest first", async () => {
  const { db, broker, mine } = await setup();
  const p = await getCustomerPortal(db, ownerOf(broker, mine), mine);
  expect(p!.customer.businessName).toBe("Mine Co");
  expect(p!.policies.map((v) => v.snapshot.startOn)).toEqual(["2026-10-01", "2025-10-01"]);
});

test("owner can't open another business; broker can open any", async () => {
  const { db, broker, mine, other } = await setup();
  expect(await getCustomerPortal(db, ownerOf(broker, other), mine)).toBeNull();
  expect((await getCustomerPortal(db, broker, other))!.policies).toEqual([]);
});

test("missing or malformed ids return null", async () => {
  const { db, broker } = await setup();
  expect(await getCustomerPortal(db, broker, crypto.randomUUID())).toBeNull();
  expect(await getCustomerPortal(db, broker, "nope")).toBeNull();
});
