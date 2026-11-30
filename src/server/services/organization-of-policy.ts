import { eq, sql } from "drizzle-orm";
import { customers, policies } from "@/db/schema";

/**
 * The organization a policy belongs to, as a subquery for stamping `integration_events` rows on insert
 * (null when there's no policy, or it no longer exists). Stamped once, so the log stays scoped after Reset demo.
 */
export function organizationOfPolicy(policyId: string | null) {
  if (!policyId) return null;
  return sql<string | null>`(${sql`select ${customers.organizationId} from ${policies} inner join ${customers} on ${eq(customers.id, policies.customerId)} where ${eq(policies.id, policyId)}`})`;
}
