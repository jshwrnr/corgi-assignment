import { neonConfig, Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import ws from "ws";
import { getEnv } from "@/env";
import * as schema from "./schema";

// Node < 22 has no global WebSocket; the Pool driver needs one for transactions.
if (typeof globalThis.WebSocket === "undefined") neonConfig.webSocketConstructor = ws;

type Db = ReturnType<typeof drizzle<typeof schema>>;
const globalForDb = globalThis as unknown as { __db?: Db };

function getDb(): Db {
  globalForDb.__db ??= drizzle({ client: new Pool({ connectionString: getEnv().DATABASE_URL }), schema });
  return globalForDb.__db;
}

/**
 * Drizzle over Neon's WebSocket pool, so multi-statement transactions work (spec §7).
 * Connected on first use, not on import: `next build` imports this module without runtime secrets.
 */
export const db: Db = new Proxy({} as Db, {
  get: (_target, prop) => Reflect.get(getDb(), prop),
});

export { schema };
