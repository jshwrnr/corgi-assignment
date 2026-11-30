import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  uniqueIndex,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import type { Explanation } from "@/domain/types";

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const calendarDate = (name: string) => date(name, { mode: "string" });

export const userRole = pgEnum("user_role", ["broker", "owner"]);
export const policyStatus = pgEnum("policy_status", ["active", "cancelled"]);
export const coverageCode = pgEnum("coverage_code", ["gl", "hnoa", "cyber", "increased_limits"]);
export const coverageLineStatus = pgEnum("coverage_line_status", ["active", "voided"]);
export const coverageLineSource = pgEnum("coverage_line_source", ["issuance", "endorsement"]);
export const ledgerEntryType = pgEnum("ledger_entry_type", [
  "premium_charge",
  "endorsement_charge",
  "correction_reversal",
  "correction_charge",
  "void_reversal",
  "cancellation_credit",
  "payment",
  "refund",
]);
export const paymentDirection = pgEnum("payment_direction", ["in", "out"]);
export const paymentStatus = pgEnum("payment_status", ["pending", "processing", "succeeded", "failed"]);
export const integrationProvider = pgEnum("integration_provider", ["stripe", "resend"]);

export const customers = pgTable("customers", {
  id: id(),
  businessName: text("business_name").notNull(),
  contactName: text("contact_name").notNull(),
  email: text("email").notNull(),
  createdAt: createdAt(),
});

export const users = pgTable("users", {
  id: id(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: text("name").notNull(),
  role: userRole("role").notNull(),
  customerId: uuid("customer_id").references(() => customers.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
});

export const policies = pgTable("policies", {
  id: id(),
  customerId: uuid("customer_id").notNull().references(() => customers.id, { onDelete: "cascade" }),
  policyNumber: text("policy_number").notNull().unique(),
  startOn: calendarDate("start_on").notNull(),
  endOn: calendarDate("end_on").notNull(),
  status: policyStatus("status").notNull().default("active"),
  cancelledOn: calendarDate("cancelled_on"),
  createdAt: createdAt(),
});

export const coverageLines = pgTable(
  "coverage_lines",
  {
    id: id(),
    policyId: uuid("policy_id").notNull().references(() => policies.id, { onDelete: "cascade" }),
    coverageCode: coverageCode("coverage_code").notNull(),
    annualPremiumCents: integer("annual_premium_cents").notNull(),
    effectiveOn: calendarDate("effective_on").notNull(),
    status: coverageLineStatus("status").notNull().default("active"),
    source: coverageLineSource("source").notNull(),
    createdAt: createdAt(),
  },
  // Each coverage at most once per policy at a time (spec §5.2).
  (t) => [uniqueIndex("coverage_lines_one_active_per_code").on(t.policyId, t.coverageCode).where(sql`${t.status} = 'active'`)],
);

export const policyEvents = pgTable(
  "policy_events",
  {
    id: id(),
    policyId: uuid("policy_id").notNull().references(() => policies.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    effectiveOn: calendarDate("effective_on").notNull(),
    reason: text("reason"),
    before: jsonb("before"),
    after: jsonb("after"),
    createdAt: createdAt(),
  },
  (t) => [index("policy_events_policy_idx").on(t.policyId)],
);

export const payments = pgTable(
  "payments",
  {
    id: id(),
    policyId: uuid("policy_id").notNull().references(() => policies.id, { onDelete: "cascade" }),
    direction: paymentDirection("direction").notNull(),
    amountCents: integer("amount_cents").notNull(),
    status: paymentStatus("status").notNull().default("pending"),
    stripeCheckoutSessionId: text("stripe_checkout_session_id").unique(),
    stripeCheckoutUrl: text("stripe_checkout_url"),
    stripePaymentIntentId: text("stripe_payment_intent_id").unique(),
    stripeRefundId: text("stripe_refund_id").unique(),
    /** For refunds (direction "out"): the incoming payment this refund returns money from. */
    refundsPaymentId: uuid("refunds_payment_id").references((): AnyPgColumn => payments.id),
    failureReason: text("failure_reason"),
    /** Why it failed: declined (card; Checkout stays open) | bank_failed | expired | replaced | error. */
    failureKind: text("failure_kind"),
    /** Set once the Stripe Checkout page can no longer be paid (expired by Stripe or closed by us). */
    checkoutClosedAt: timestamp("checkout_closed_at", { withTimezone: true }),
    succeededAt: timestamp("succeeded_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("payments_policy_idx").on(t.policyId)],
);

/** Append-only. Never update or delete rows (spec §5.4). */
export const ledgerEntries = pgTable(
  "ledger_entries",
  {
    id: id(),
    policyId: uuid("policy_id").notNull().references(() => policies.id, { onDelete: "cascade" }),
    type: ledgerEntryType("type").notNull(),
    amountCents: integer("amount_cents").notNull(),
    coverageLineId: uuid("coverage_line_id").references(() => coverageLines.id),
    reversesEntryId: uuid("reverses_entry_id").references((): AnyPgColumn => ledgerEntries.id),
    policyEventId: uuid("policy_event_id").references(() => policyEvents.id),
    paymentId: uuid("payment_id").references(() => payments.id),
    effectiveOn: calendarDate("effective_on").notNull(),
    // No ON DELETE action: ledger rows are never modified, so users with entries can't be deleted.
    createdBy: uuid("created_by").references(() => users.id),
    explanation: jsonb("explanation").$type<Explanation>().notNull(),
    createdAt: createdAt(),
    /** Insertion order. Rows from one transaction share created_at; seq keeps reversal-before-charge. */
    seq: bigint("seq", { mode: "number" }).generatedAlwaysAsIdentity().notNull(),
  },
  (t) => [
    index("ledger_entries_policy_idx").on(t.policyId),
    // A charge can be reversed at most once (spec §5.6: never reverse the original twice).
    uniqueIndex("ledger_entries_reversed_once").on(t.reversesEntryId).where(sql`${t.reversesEntryId} is not null`),
    // A payment or refund is booked into the ledger at most once, however many webhooks arrive.
    uniqueIndex("ledger_entries_one_per_payment").on(t.paymentId).where(sql`${t.paymentId} is not null`),
  ],
);

export const integrationEvents = pgTable("integration_events", {
  id: id(),
  provider: integrationProvider("provider").notNull(),
  eventId: text("event_id").notNull().unique(),
  type: text("type").notNull(),
  payload: jsonb("payload").notNull(),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  processedAt: timestamp("processed_at", { withTimezone: true }),
  // No FKs: these rows outlive "Reset demo" (spec §8.1).
  policyId: uuid("policy_id"),
  paymentId: uuid("payment_id"),
});

export const idempotencyKeys = pgTable("idempotency_keys", {
  key: text("key").primaryKey(),
  action: text("action").notNull(),
  result: jsonb("result"),
  createdAt: createdAt(),
});

export const settings = pgTable("settings", {
  id: integer("id").primaryKey().default(1),
  asOfOn: calendarDate("as_of_on"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().default(sql`now()`),
});
