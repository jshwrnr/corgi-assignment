import { randomInt } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { coverageLines, customers, ledgerEntries, policies } from "@/db/schema";
import { computeBalance } from "@/domain/balance";
import { COVERAGES } from "@/domain/catalog";
import type { CalendarDate } from "@/domain/dates";
import { planIssuance, validateTerm } from "@/domain/issuance";
import type { Cents } from "@/domain/money";
import { err, ok, type Result } from "@/domain/result";
import type { CoverageCode } from "@/domain/types";
import { calendarDate, idempotencyKey } from "@/lib/validation";
import type { SessionUser } from "../auth/session";
import type { AppDb, Tx } from "../db-types";
import { withIdempotency } from "../idempotency";
import { postChange } from "../ledger/post";

const addOnCode = z.enum(["hnoa", "cyber", "increased_limits"] satisfies CoverageCode[]);

export const issuePolicyInput = z.object({
  customerId: z.uuid(),
  startOn: calendarDate,
  endOn: calendarDate,
  addOns: z.array(addOnCode).refine((a) => new Set(a).size === a.length, "Each coverage can only be added once."),
  idempotencyKey,
});

export interface IssuedPolicy {
  policyId: string;
  policyNumber: string;
  totalCents: Cents;
}

async function insertPolicyRow(tx: Tx, values: { customerId: string; startOn: CalendarDate; endOn: CalendarDate }) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const policyNumber = `PL-${values.startOn.slice(0, 4)}-${String(randomInt(100000)).padStart(5, "0")}`;
    const [row] = await tx.insert(policies).values({ ...values, policyNumber }).onConflictDoNothing().returning();
    if (row) return row;
  }
  throw new Error("Could not allocate a policy number");
}

export async function issuePolicy(
  db: AppDb,
  actor: SessionUser,
  raw: z.input<typeof issuePolicyInput>,
  ctx: { asOf: CalendarDate },
): Promise<Result<IssuedPolicy>> {
  if (actor.role !== "broker" || !actor.organizationId) return err("forbidden", "Only brokers can issue policies.");
  const organizationId = actor.organizationId;
  const parsed = issuePolicyInput.safeParse(raw);
  if (!parsed.success) return err("invalid_input", parsed.error.issues[0]?.message ?? "Check the form.");
  const input = parsed.data;
  const term = validateTerm(input.startOn, input.endOn);
  if (!term.ok) return term;

  return db.transaction((tx) =>
    withIdempotency<IssuedPolicy>(tx, { key: input.idempotencyKey, action: "issue_policy", scope: `${actor.userId}:${input.customerId}` }, async () => {
      const [customer] = await tx
        .select({ id: customers.id })
        .from(customers)
        .where(and(eq(customers.id, input.customerId), eq(customers.organizationId, organizationId)))
        .limit(1);
      if (!customer) return err("customer_not_found", "That customer doesn't exist.");

      const policy = await insertPolicyRow(tx, { customerId: customer.id, startOn: input.startOn, endOn: input.endOn });
      const codes: CoverageCode[] = ["gl", ...input.addOns];
      // Prices always come from the catalog, never from the client.
      const lines = await tx
        .insert(coverageLines)
        .values(codes.map((code) => ({ policyId: policy.id, coverageCode: code, annualPremiumCents: COVERAGES[code].annualPremiumCents, effectiveOn: input.startOn, source: "issuance" as const })))
        .returning();

      const plan = planIssuance({
        startOn: input.startOn,
        endOn: input.endOn,
        lines: lines.map((l) => ({ coverageLineId: l.id, coverageCode: l.coverageCode, annualPremiumCents: l.annualPremiumCents })),
      });
      if (!plan.ok) throw new Error(`issuance plan failed after validation: ${plan.error.code}`);

      await postChange(tx, {
        policyId: policy.id,
        actorId: actor.userId,
        asOf: ctx.asOf,
        event: { type: "policy_issued", after: { startOn: input.startOn, endOn: input.endOn, coverages: codes, totalCents: plan.value.totalCents } },
        drafts: plan.value.entries,
      });
      return ok({ policyId: policy.id, policyNumber: policy.policyNumber, totalCents: plan.value.totalCents });
    }),
  );
}

/** A policyholder's own policies, or every policy in the broker's organization. */
export async function listPolicies(db: AppDb, actor: SessionUser) {
  if (actor.role === "owner" && !actor.customerId) return [];
  if (actor.role === "broker" && !actor.organizationId) return [];
  const rows = await db
    .select({
      id: policies.id,
      policyNumber: policies.policyNumber,
      customerId: policies.customerId,
      businessName: customers.businessName,
      startOn: policies.startOn,
      endOn: policies.endOn,
      status: policies.status,
      balanceCents: sql<number>`coalesce(sum(${ledgerEntries.amountCents}), 0)::int`,
    })
    .from(policies)
    .innerJoin(customers, eq(customers.id, policies.customerId))
    .leftJoin(ledgerEntries, eq(ledgerEntries.policyId, policies.id))
    .where(actor.role === "owner" ? eq(policies.customerId, actor.customerId!) : eq(customers.organizationId, actor.organizationId!))
    .groupBy(policies.id, customers.businessName)
    .orderBy(desc(policies.createdAt));
  return rows.map(({ balanceCents, ...r }) => ({ ...r, balance: computeBalance([{ amountCents: Number(balanceCents) }]) }));
}
