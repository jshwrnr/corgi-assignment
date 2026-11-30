import { config } from "dotenv";

config({ path: ".env.local" });

async function main() {
  const { db } = await import("./index");
  const { customers, settings, users } = await import("./schema");
  const { hashPassword } = await import("../server/auth/password");
  const { DEMO_ACCOUNTS, DEMO_CUSTOMER } = await import("../lib/demo-accounts");
  const { eq } = await import("drizzle-orm");

  const [broker, owner] = DEMO_ACCOUNTS;

  let [customer] = await db.select().from(customers).where(eq(customers.email, DEMO_CUSTOMER.email)).limit(1);
  customer ??= (await db.insert(customers).values(DEMO_CUSTOMER).returning())[0];
  if (!customer) throw new Error("could not create demo customer");

  for (const acct of [broker, owner]) {
    const passwordHash = await hashPassword(acct.password);
    await db
      .insert(users)
      .values({
        email: acct.email,
        name: acct.name,
        role: acct.role,
        passwordHash,
        customerId: acct.role === "owner" ? customer.id : null,
      })
      .onConflictDoUpdate({ target: users.email, set: { passwordHash, name: acct.name } });
  }

  await db.insert(settings).values({ id: 1, asOfOn: null }).onConflictDoNothing();

  const count = await db.$count(users);
  console.log(`Seeded: ${count} users, customer "${customer.businessName}".`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
