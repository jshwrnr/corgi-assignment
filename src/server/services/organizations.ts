import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { customerMembers, customers, organizationMembers, organizations } from "@/db/schema";
import { err, ok, type Result } from "@/domain/result";
import { idempotencyKey } from "@/lib/validation";
import { isCustomerMember, isMember } from "../auth/access";
import type { SessionUser } from "../auth/session";
import type { AppDb, DbOrTx } from "../db-types";
import { withIdempotency } from "../idempotency";

/**
 * What the sidebar's switcher calls an organization depends on who's looking. For a broker it's a brokerage
 * (`organizations`); for a policyholder it's one of their businesses (a `customers` row they're a member of).
 * Either way they work in one at a time, switch between the ones they belong to, and can start a new one.
 */
export const createOrganizationInput = z.object({
  name: z.string().trim().min(2, "Enter the organization's name.").max(80, "Keep the name under 80 characters."),
  idempotencyKey,
});

export interface OrganizationSummary {
  id: string;
  name: string;
}

/**
 * Starts a new organization and makes the actor its first member. A broker's starts with no customers. A
 * policyholder's is a new business with the same brokerage as the one they're in, so their broker can insure it;
 * it starts with no policies.
 */
export async function createOrganization(db: AppDb, actor: SessionUser, raw: z.input<typeof createOrganizationInput>): Promise<Result<OrganizationSummary>> {
  const parsed = createOrganizationInput.safeParse(raw);
  if (!parsed.success) return err("invalid_input", parsed.error.issues[0]?.message ?? "Check the form.");
  const input = parsed.data;

  if (actor.role === "owner") {
    const brokerageId = actor.customerId && (await isCustomerMember(db, actor.userId, actor.customerId)) ? await brokerageOf(db, actor.customerId) : null;
    if (!brokerageId) return err("forbidden", "Open one of your businesses first.");
    return db.transaction((tx) =>
      withIdempotency<OrganizationSummary>(tx, { key: input.idempotencyKey, action: "create_business", scope: actor.userId }, async () => {
        const [business] = await tx
          .insert(customers)
          .values({ organizationId: brokerageId, businessName: input.name, contactName: actor.name, email: actor.email })
          .returning({ id: customers.id, name: customers.businessName });
        await tx.insert(customerMembers).values({ customerId: business!.id, userId: actor.userId });
        return ok(business!);
      }),
    );
  }

  return db.transaction((tx) =>
    withIdempotency<OrganizationSummary>(tx, { key: input.idempotencyKey, action: "create_organization", scope: actor.userId }, async () => {
      const [org] = await tx.insert(organizations).values({ name: input.name }).returning({ id: organizations.id, name: organizations.name });
      await tx.insert(organizationMembers).values({ organizationId: org!.id, userId: actor.userId });
      return ok(org!);
    }),
  );
}

async function brokerageOf(db: DbOrTx, customerId: string): Promise<string | null> {
  const [row] = await db.select({ organizationId: customers.organizationId }).from(customers).where(eq(customers.id, customerId)).limit(1);
  return row?.organizationId ?? null;
}

/** The organizations the actor belongs to (a policyholder's businesses), oldest membership first. */
export async function listOrganizations(db: DbOrTx, actor: SessionUser): Promise<OrganizationSummary[]> {
  if (actor.role === "owner") {
    return db
      .select({ id: customers.id, name: customers.businessName })
      .from(customerMembers)
      .innerJoin(customers, eq(customers.id, customerMembers.customerId))
      .where(eq(customerMembers.userId, actor.userId))
      .orderBy(asc(customerMembers.createdAt), asc(customers.businessName));
  }
  return db
    .select({ id: organizations.id, name: organizations.name })
    .from(organizationMembers)
    .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
    .where(eq(organizationMembers.userId, actor.userId))
    .orderBy(asc(organizationMembers.createdAt), asc(organizations.name));
}

/** Where a broker lands after logging in: their oldest organization. Null when they belong to none. */
export async function defaultOrganizationId(db: DbOrTx, userId: string): Promise<string | null> {
  const [first] = await db
    .select({ id: organizationMembers.organizationId })
    .from(organizationMembers)
    .where(eq(organizationMembers.userId, userId))
    .orderBy(asc(organizationMembers.createdAt))
    .limit(1);
  return first?.id ?? null;
}

/** Where a policyholder lands after logging in: their oldest business. Null when they belong to none. */
export async function defaultBusinessId(db: DbOrTx, userId: string): Promise<string | null> {
  const [first] = await db
    .select({ id: customerMembers.customerId })
    .from(customerMembers)
    .where(eq(customerMembers.userId, userId))
    .orderBy(asc(customerMembers.createdAt))
    .limit(1);
  return first?.id ?? null;
}

/** The actor's session, working in organization `id` instead (a policyholder's business). */
export function sessionIn(actor: SessionUser, id: string): SessionUser {
  return actor.role === "owner" ? { ...actor, customerId: id } : { ...actor, organizationId: id };
}

/** The actor's session moved into organization `id`, if they belong to it. The caller re-signs the session with it. */
export async function switchOrganization(db: DbOrTx, actor: SessionUser, id: string): Promise<Result<SessionUser>> {
  const valid = z.uuid().safeParse(id).success;
  const member = valid && (actor.role === "owner" ? await isCustomerMember(db, actor.userId, id) : await isMember(db, actor.userId, id));
  if (!member) return err("not_a_member", "You're not a member of that organization.");
  return ok(sessionIn(actor, id));
}
