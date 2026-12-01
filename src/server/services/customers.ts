import { randomInt } from "node:crypto";
import { count, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { customerMembers, customers, policies, users } from "@/db/schema";
import { err, ok, type Result } from "@/domain/result";
import { idempotencyKey, invalidInput } from "@/lib/validation";
import type { SessionUser } from "../auth/session";
import { hashPassword } from "../auth/password";
import type { AppDb } from "../db-types";
import { withIdempotency } from "../idempotency";

export const createCustomerInput = z.object({
  businessName: z.string().trim().min(2, "Enter the business name."),
  contactName: z.string().trim().min(2, "Enter the contact's name."),
  email: z.email("Enter a valid email address.").transform((s) => s.trim().toLowerCase()),
  idempotencyKey,
});

export interface CreatedCustomer {
  customerId: string;
  /** `password` is only present the first time; it is never stored in plain text. */
  login: { email: string; password: string | null };
}

/** No i, l, o, 0 or 1: nothing to confuse when the broker reads it out. */
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

/** A first password the broker passes on, e.g. "k7mq-x3pa-9fhw": 12 random characters, about 59 bits. */
export function generatePassword(): string {
  const group = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  return `${group()}-${group()}-${group()}`;
}

export async function createCustomer(db: AppDb, actor: SessionUser, raw: z.input<typeof createCustomerInput>): Promise<Result<CreatedCustomer>> {
  if (actor.role !== "broker" || !actor.organizationId) return err("forbidden", "Only brokers can add customers.");
  const organizationId = actor.organizationId;
  const parsed = createCustomerInput.safeParse(raw);
  if (!parsed.success) return invalidInput(parsed.error);
  const input = parsed.data;

  let password: string | null = null;
  const result = await db.transaction((tx) =>
    withIdempotency<CreatedCustomer>(tx, { key: input.idempotencyKey, action: "create_customer", scope: `${actor.userId}:${organizationId}` }, async () => {
      const [taken] = await tx.select({ id: users.id }).from(users).where(eq(users.email, input.email)).limit(1);
      if (taken) return err("email_taken", "Someone already uses that email to log in.");
      const [customer] = await tx
        .insert(customers)
        .values({ organizationId, businessName: input.businessName, contactName: input.contactName, email: input.email })
        .returning({ id: customers.id });
      password = generatePassword();
      const [owner] = await tx
        .insert(users)
        .values({
          email: input.email,
          name: input.contactName,
          role: "owner",
          customerId: customer!.id,
          passwordHash: await hashPassword(password),
        })
        .returning({ id: users.id });
      await tx.insert(customerMembers).values({ customerId: customer!.id, userId: owner!.id });
      // Stored for replays without the password.
      return ok({ customerId: customer!.id, login: { email: input.email, password: null } });
    }),
  );
  if (result.ok && password) return ok({ ...result.value, login: { ...result.value.login, password } });
  return result;
}

/** The customers of the organization the broker is working in. */
export async function listCustomers(db: AppDb, actor: SessionUser) {
  if (actor.role !== "broker" || !actor.organizationId) return [];
  return db
    .select({
      id: customers.id,
      businessName: customers.businessName,
      contactName: customers.contactName,
      email: customers.email,
      createdAt: customers.createdAt,
      policyCount: count(policies.id),
    })
    .from(customers)
    .leftJoin(policies, eq(policies.customerId, customers.id))
    .where(eq(customers.organizationId, actor.organizationId))
    .groupBy(customers.id)
    .orderBy(desc(customers.createdAt));
}
