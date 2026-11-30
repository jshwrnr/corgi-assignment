// Test-only: an in-memory Postgres with the real migrations applied.
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "@/db/schema";
import { DEMO_ORGANIZATION } from "@/lib/demo-accounts";
import type { SessionUser } from "./auth/session";
import type { AppDb } from "./db-types";

export async function createTestDb(): Promise<{ db: AppDb; broker: SessionUser }> {
  const pg = drizzle({ client: new PGlite(), schema });
  await migrate(pg, { migrationsFolder: "drizzle" });
  const db = pg as unknown as AppDb;
  const [u] = await db
    .insert(schema.users)
    .values({ email: "broker@test.test", name: "Test Broker", role: "broker", passwordHash: "x" })
    .returning();
  await db.insert(schema.settings).values({ id: 1, asOfOn: null });
  // Migration 0006 creates the demo organization; the test broker works in it.
  await db.insert(schema.organizationMembers).values({ organizationId: DEMO_ORGANIZATION.id, userId: u!.id });
  return { db, broker: { userId: u!.id, role: "broker", customerId: null, organizationId: DEMO_ORGANIZATION.id, name: u!.name, email: u!.email } };
}
