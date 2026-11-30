import { config } from "dotenv";

config({ path: ".env.local" });

/** Creates the broker and, on an empty database, the three demo businesses. Safe to run again. */
async function main() {
  const { db } = await import("./index");
  const { customers, settings, users } = await import("./schema");
  const { hashPassword } = await import("../server/auth/password");
  const { DEMO_ACCOUNTS } = await import("../lib/demo-accounts");
  const { ensureDemoOrganization, seedDemo } = await import("../server/demo/seed-scenario");
  const { DEMO_ORGANIZATION } = await import("../lib/demo-accounts");
  const { eq } = await import("drizzle-orm");

  const broker = DEMO_ACCOUNTS[0];
  const passwordHash = await hashPassword(broker.password);
  const [b] = await db
    .insert(users)
    .values({ email: broker.email, name: broker.name, role: "broker", passwordHash })
    .onConflictDoUpdate({ target: users.email, set: { passwordHash, name: broker.name } })
    .returning();
  await db.insert(settings).values({ id: 1, asOfOn: null }).onConflictDoNothing();
  await ensureDemoOrganization(db, b!.id);

  const existing = await db.$count(customers, eq(customers.organizationId, DEMO_ORGANIZATION.id));
  if (existing === 0) {
    await seedDemo(db, { userId: b!.id, role: "broker", customerId: null, organizationId: DEMO_ORGANIZATION.id, name: b!.name, email: b!.email });
    console.log("Seeded the broker and three demo businesses.");
  } else {
    // Keep the demo owner's password in sync even when data already exists.
    await db.update(users).set({ passwordHash: await hashPassword(DEMO_ACCOUNTS[1].password) }).where(eq(users.email, DEMO_ACCOUNTS[1].email));
    console.log(`Broker ready; ${existing} customers already exist (use Reset demo in Settings to start over).`);
  }
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
