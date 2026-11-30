import { and, desc, eq, inArray } from "drizzle-orm";
import { customers, integrationEvents, policies } from "@/db/schema";
import { canSeeCustomer } from "../auth/access";
import type { SessionUser } from "../auth/session";
import type { DbOrTx } from "../db-types";

type Obj = Record<string, unknown>;
const s = (v: unknown) => (typeof v === "string" ? v : null);

export interface SentEmail {
  id: string;
  messageId: string;
  kind: string | null;
  subject: string;
  text: string;
  intendedTo: string | null;
  deliveredTo: string | null;
  sentAt: string;
  policyId: string;
  policyNumber: string | null;
}

/** Emails sent about a customer's policies (the Documents page). Owners only see their own; brokers their organization's. */
export async function listCustomerEmails(db: DbOrTx, viewer: SessionUser, customerId: string): Promise<SentEmail[]> {
  const [customer] = await db.select({ id: customers.id, organizationId: customers.organizationId }).from(customers).where(eq(customers.id, customerId)).limit(1);
  if (!customer || !canSeeCustomer(viewer, customer)) return [];
  const rows = await db
    .select({ e: integrationEvents, policyId: policies.id, policyNumber: policies.policyNumber })
    .from(integrationEvents)
    .innerJoin(policies, eq(policies.id, integrationEvents.policyId))
    .where(and(eq(policies.customerId, customerId), eq(integrationEvents.provider, "resend"), eq(integrationEvents.type, "email.sent")))
    .orderBy(desc(integrationEvents.receivedAt));
  return rows.map(({ e, policyId, policyNumber }) => {
    const p = (e.payload ?? {}) as Obj;
    return {
      id: e.id,
      messageId: e.eventId,
      kind: s(p.kind),
      subject: s(p.subject) ?? "(no subject)",
      text: s(p.text) ?? "",
      intendedTo: s(p.intendedTo),
      deliveredTo: s(p.deliveredTo),
      sentAt: e.receivedAt.toISOString(),
      policyId,
      policyNumber,
    };
  });
}

export interface IntegrationEventRow {
  id: string;
  provider: "stripe" | "resend";
  eventId: string;
  type: string;
  receivedAt: string;
  processedAt: string | null;
  policyId: string | null;
  policyNumber: string | null;
  payload: unknown;
}

/** Every Stripe webhook and Resend send about the broker's organization (the Integrations page — sandbox evidence). */
export async function listIntegrationEvents(db: DbOrTx, viewer: SessionUser, filter: { provider?: "stripe" | "resend"; limit?: number }): Promise<IntegrationEventRow[]> {
  if (viewer.role !== "broker" || !viewer.organizationId) return [];
  const rows = await db
    .select({ e: integrationEvents, policyNumber: policies.policyNumber })
    .from(integrationEvents)
    .leftJoin(policies, eq(policies.id, integrationEvents.policyId))
    .where(and(eq(integrationEvents.organizationId, viewer.organizationId), filter.provider ? inArray(integrationEvents.provider, [filter.provider]) : undefined))
    .orderBy(desc(integrationEvents.receivedAt))
    .limit(filter.limit ?? 200);
  return rows.map(({ e, policyNumber }) => ({
    id: e.id,
    provider: e.provider,
    eventId: e.eventId,
    type: e.type,
    receivedAt: e.receivedAt.toISOString(),
    processedAt: e.processedAt?.toISOString() ?? null,
    policyId: e.policyId,
    policyNumber,
    payload: e.payload,
  }));
}
