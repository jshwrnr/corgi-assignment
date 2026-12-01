// The scenario the reviewers will run, end to end against the database: a paid policy and a paid coverage change,
// then three weeks later the broker moves the coverage's start date a week earlier.
import { and, eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { payments } from "@/db/schema";
import { amountDueBreakdown } from "@/domain/breakdown";
import { describeEventForCustomer } from "@/domain/customer-copy";
import { buildStatementView } from "@/domain/statement-view";
import { loadPolicySnapshot } from "../ledger/snapshot";
import { fakeGateway } from "../stripe/fake-gateway";
import { createTestDb } from "../test-db";
import { startCheckout } from "./checkout";
import { addEndorsement, correctEffectiveDate } from "./endorsements";
import { addCustomer, ownerOf } from "./fixtures";
import { getPolicyView } from "./policy-view";
import { issuePolicy } from "./policies";
import { handleStripeEvent } from "./stripe-events";

type Db = Awaited<ReturnType<typeof createTestDb>>["db"];
let n = 0;

/** The customer pays what's due: Checkout session, then Stripe's webhook. Returns the amount Stripe was asked for. */
async function pay(db: Db, owner: ReturnType<typeof ownerOf>, policyId: string, asOf: string) {
  const fake = fakeGateway();
  const started = await startCheckout(db, fake.gateway, owner, { policyId, idempotencyKey: crypto.randomUUID() }, { origin: "http://x" });
  if (!started.ok) throw new Error(started.error.code);
  const [p] = await db.select().from(payments).where(and(eq(payments.policyId, policyId), eq(payments.status, "pending")));
  const object = { id: p!.stripeCheckoutSessionId, payment_status: "paid", payment_intent: `pi_debrief_${++n}`, metadata: { paymentId: p!.id, policyId } };
  await handleStripeEvent(db, { id: `evt_debrief_${n}`, type: "checkout.session.completed", data: { object } }, { asOf });
  return fake.sessions[0]!.amountCents;
}

test("debrief: Cyber recorded from Nov 1 and paid; on Nov 22 it's corrected to Oct 25 → $23.02 due, original charge kept", async () => {
  const { db, broker } = await createTestDb();
  const customerId = await addCustomer(db, broker, "Maple & Rye Bakery LLC");
  const owner = ownerOf(broker, customerId);

  // Oct 1: GL $1,800/yr for Oct 1, 2026 → Oct 1, 2027 (365 days), paid in full.
  const issued = await issuePolicy(db, broker, { customerId, startOn: "2026-10-01", endOn: "2027-10-01", addOns: [], idempotencyKey: crypto.randomUUID() }, { asOf: "2026-10-01" });
  if (!issued.ok) throw new Error(issued.error.code);
  const policyId = issued.value.policyId;
  expect(await pay(db, owner, policyId, "2026-10-01")).toBe(180000);

  // Nov 1: Cyber $1,200/yr from Nov 1: 334 of 365 days = $1,098.08, paid.
  const added = await addEndorsement(db, broker, { policyId, coverageCode: "cyber", effectiveOn: "2026-11-01", expectedChargeCents: 109808, idempotencyKey: crypto.randomUUID() }, { asOf: "2026-11-01" });
  if (!added.ok) throw new Error(added.error.code);
  expect(await pay(db, owner, policyId, "2026-11-01")).toBe(109808);
  expect((await getPolicyView(db, owner, policyId))!.balance.amountDueCents).toBe(0);

  // Nov 22, three weeks later: Cyber really started Oct 25. 341 of 365 days = $1,121.10, so +$23.02.
  const original = (await loadPolicySnapshot(db, policyId))!.entries.find((e) => e.type === "endorsement_charge")!;
  const fixed = await correctEffectiveDate(
    db,
    broker,
    { policyId, coverageLineId: added.value.lineId, newEffectiveOn: "2026-10-25", reason: "Customer's contract started a week earlier", expectedChargeEntryId: original.id, expectedNewChargeCents: 112110, idempotencyKey: crypto.randomUUID() },
    { asOf: "2026-11-22" },
  );
  expect(fixed).toMatchObject({ ok: true, value: { oldChargeCents: 109808, newChargeCents: 112110, netCents: 2302, balanceBeforeCents: 0, balanceAfterCents: 2302 } });

  // What the customer sees.
  const view = (await getPolicyView(db, owner, policyId))!;
  expect(view.balance).toMatchObject({ amountDueCents: 2302, creditCents: 0 });

  // The ledger keeps everything: the original charge (now marked reversed), its reversal and the new charge.
  const entries = view.snapshot.entries.map((e) => [e.type, e.amountCents, e.postedOn, e.coverageEffectiveOn]);
  expect(entries).toEqual([
    ["premium_charge", 180000, "2026-10-01", "2026-10-01"],
    ["payment", -180000, "2026-10-01", null],
    ["endorsement_charge", 109808, "2026-11-01", "2026-11-01"],
    ["payment", -109808, "2026-11-01", null],
    ["correction_reversal", -109808, "2026-11-22", "2026-11-01"],
    ["correction_charge", 112110, "2026-11-22", "2026-10-25"],
  ]);

  // Statement: the original row is struck through; the correction is one group with its reason and net +$23.02.
  const statement = buildStatementView(view.snapshot.entries, view.events);
  const originalRow = statement.find((i) => i.kind === "entry" && i.row.entry.id === original.id);
  expect(originalRow).toMatchObject({ kind: "entry", row: { isReversed: true } });
  expect(statement.at(-1)).toMatchObject({ kind: "group", eventType: "endorsement_corrected", reason: "Customer's contract started a week earlier", netCents: 2302, balanceAfterCents: 2302 });

  // "Why this amount": premium in force per coverage, minus payments, equals what's due.
  expect(amountDueBreakdown(view.snapshot)).toEqual({
    lines: [
      { label: "General Liability", cents: 180000, detail: expect.any(String) },
      { label: "Cyber add-on", cents: 112110, detail: expect.stringContaining("341 of 365 days") },
      { label: "Payments received", cents: -289808 },
    ],
    totalCents: 2302,
  });

  // History, in the customer's words.
  const event = view.events.find((e) => e.type === "endorsement_corrected")!;
  expect(describeEventForCustomer(event)).toBe(
    "We corrected the start date of your Cyber add-on from Nov 1, 2026 to Oct 25, 2026. Because it started 7 days earlier, this added $23.02 to your balance.",
  );

  // The customer pays the difference; Stripe is asked for exactly $23.02 and the account settles.
  expect(await pay(db, owner, policyId, "2026-11-22")).toBe(2302);
  expect((await getPolicyView(db, owner, policyId))!.balance).toMatchObject({ amountDueCents: 0, creditCents: 0 });
});
