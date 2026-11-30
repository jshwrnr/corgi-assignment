import { expect, test } from "vitest";
import { integrationEvents } from "@/db/schema";
import { createTestDb } from "../test-db";
import { listCustomerEmails, listIntegrationEvents } from "./evidence";
import { addCustomer, ownerOf } from "./fixtures";
import { organizationOfPolicy } from "./organization-of-policy";
import { issuePolicy } from "./policies";

async function setup() {
  const { db, broker } = await createTestDb();
  const mine = await addCustomer(db, broker, "Mine Co");
  const other = await addCustomer(db, broker, "Other Co");
  const ids: string[] = [];
  for (const c of [mine, other]) {
    const r = await issuePolicy(db, broker, { customerId: c, startOn: "2026-10-01", endOn: "2027-10-01", addOns: [], idempotencyKey: crypto.randomUUID() }, { asOf: "2026-10-01" });
    if (!r.ok) throw new Error();
    ids.push(r.value.policyId);
  }
  await db.insert(integrationEvents).values([
    { provider: "resend", eventId: "msg_mine", type: "email.sent", payload: { kind: "policy_issued", subject: "Mine", text: "Hi", intendedTo: "a@b.test", deliveredTo: "inbox@x.com" }, policyId: ids[0], organizationId: organizationOfPolicy(ids[0]!), receivedAt: new Date("2026-11-30T10:00:00Z") },
    { provider: "resend", eventId: "msg_other", type: "email.sent", payload: { kind: "policy_issued", subject: "Other", text: "Hi" }, policyId: ids[1], organizationId: organizationOfPolicy(ids[1]!), receivedAt: new Date("2026-11-30T10:01:00Z") },
    { provider: "resend", eventId: "failed:1", type: "email.failed", payload: { kind: "payment_received", subject: "Failed one", error: "x" }, policyId: ids[0], organizationId: organizationOfPolicy(ids[0]!), receivedAt: new Date("2026-11-30T10:02:00Z") },
    { provider: "stripe", eventId: "evt_1", type: "checkout.session.completed", payload: {}, policyId: ids[0], organizationId: organizationOfPolicy(ids[0]!), receivedAt: new Date("2026-11-30T10:03:00Z") },
  ]);
  return { db, broker, mine, other };
}

test("Documents lists only this customer's sent emails, newest first", async () => {
  const { db, broker, mine } = await setup();
  const emails = await listCustomerEmails(db, ownerOf(broker, mine), mine);
  expect(emails.map((e) => e.subject)).toEqual(["Mine"]);
  expect(emails[0]).toMatchObject({ intendedTo: "a@b.test", deliveredTo: "inbox@x.com", messageId: "msg_mine" });
});

test("owners can't read another customer's emails; brokers can", async () => {
  const { db, broker, mine, other } = await setup();
  expect(await listCustomerEmails(db, ownerOf(broker, other), mine)).toEqual([]);
  expect((await listCustomerEmails(db, broker, other)).map((e) => e.subject)).toEqual(["Other"]);
});

test("Integrations lists every event newest first with the policy number; broker only; filter by provider", async () => {
  const { db, broker, mine } = await setup();
  const all = await listIntegrationEvents(db, broker, {});
  expect(all.map((e) => e.eventId)).toEqual(["evt_1", "failed:1", "msg_other", "msg_mine"]);
  expect(all[0]!.policyNumber).toMatch(/^PL-2026-\d{5}$/);
  expect((await listIntegrationEvents(db, broker, { provider: "stripe" })).map((e) => e.eventId)).toEqual(["evt_1"]);
  expect(await listIntegrationEvents(db, ownerOf(broker, mine), {})).toEqual([]);
});
