import { neonConfig, Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import ws from "ws";
import { getEnv } from "@/env";
import * as schema from "./schema";

// Node < 22 has no global WebSocket; the Pool driver needs one for transactions.
if (typeof globalThis.WebSocket === "undefined") neonConfig.webSocketConstructor = ws;

type Db = ReturnType<typeof drizzle<typeof schema>>;
const globalForDb = globalThis as unknown as { __db?: Db };

/** Drizzle over Neon's WebSocket pool, so multi-statement transactions work (spec §7). */
export const db: Db =
  globalForDb.__db ?? drizzle({ client: new Pool({ connectionString: getEnv().DATABASE_URL }), schema });
if (process.env.NODE_ENV !== "production") globalForDb.__db = db;

export { schema };
