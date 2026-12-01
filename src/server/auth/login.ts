import { and, count, eq, gt } from "drizzle-orm";
import { loginAttempts, users } from "@/db/schema";
import { err, ok, type Result } from "@/domain/result";
import type { AppDb } from "../db-types";
import { verifyPassword } from "./password";

export const MAX_FAILURES_PER_EMAIL_AND_IP = 10;
const MAX_FAILURES_PER_IP = 50;
const WINDOW_MS = 15 * 60_000;

/** A bcrypt hash of a random string, compared against when the email is unknown so both answers take as long. */
const DUMMY_HASH = "$2b$10$r/za.GU2ytrh8mpncNuM7.1sDA77u3Pj.Due3OWc3hquSmcC6IA.i";

type User = typeof users.$inferSelect;

/**
 * Checks an email and password. Every failure is recorded; after too many from one address (for one email, or in
 * total) that address is refused for 15 minutes, even with the right password. Limits are per address so a public
 * demo login can't be locked for everyone by one person guessing. Wrong password and unknown email look the same.
 */
export async function authenticate(db: AppDb, input: { email: string; password: string; ip: string }, now = new Date()): Promise<Result<User>> {
  const since = new Date(now.getTime() - WINDOW_MS);
  const recent = (...where: Parameters<typeof and>) =>
    db.select({ n: count() }).from(loginAttempts).where(and(gt(loginAttempts.createdAt, since), ...where)).then((r) => r[0]?.n ?? 0);
  const [forPair, forIp] = await Promise.all([recent(eq(loginAttempts.email, input.email), eq(loginAttempts.ip, input.ip)), recent(eq(loginAttempts.ip, input.ip))]);
  if (forPair >= MAX_FAILURES_PER_EMAIL_AND_IP || forIp >= MAX_FAILURES_PER_IP) {
    return err("too_many_attempts", "Too many attempts. Try again in 15 minutes.");
  }

  const [user] = await db.select().from(users).where(eq(users.email, input.email)).limit(1);
  const valid = await verifyPassword(input.password, user?.passwordHash ?? DUMMY_HASH);
  if (user && valid) return ok(user);
  await db.insert(loginAttempts).values({ email: input.email, ip: input.ip, createdAt: now });
  return err("invalid_credentials", "Email or password is incorrect.");
}
