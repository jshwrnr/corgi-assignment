import { integrationEvents } from "@/db/schema";
import { redactEmails } from "@/lib/redact";
import type { DbOrTx } from "../db-types";
import { organizationOfPolicy } from "../services/organization-of-policy";
import type { Email } from "./templates";
import type { Mailer } from "./mailer";

export type EmailKind =
  | "policy_issued"
  | "endorsement_added"
  | "endorsement_corrected"
  | "endorsement_voided"
  | "policy_cancelled"
  | "payment_received"
  | "refund_sent";

/** Sends one email and logs it in integration_events. Never throws: a failed send is logged with its reason. */
export async function sendLogged(
  db: DbOrTx,
  mailer: Mailer,
  a: { policyId: string | null; kind: EmailKind; intendedTo: string; deliverTo: string; email: Email; idempotencyKey: string },
): Promise<{ sent: true; messageId: string } | { sent: false; error: string }> {
  // The real demo inbox is private: logs and pages only ever say "demo inbox".
  const base = { kind: a.kind, intendedTo: a.intendedTo, deliveredTo: a.deliverTo === a.intendedTo ? a.intendedTo : "demo inbox", subject: a.email.subject, text: a.email.text };
  try {
    const { id } = await mailer.send({ to: a.deliverTo, subject: a.email.subject, text: a.email.text, html: a.email.html, idempotencyKey: a.idempotencyKey });
    await db
      .insert(integrationEvents)
      .values({ provider: "resend", eventId: id, type: "email.sent", payload: base, policyId: a.policyId, organizationId: organizationOfPolicy(a.policyId), processedAt: new Date() })
      .onConflictDoNothing();
    return { sent: true, messageId: id };
  } catch (e) {
    const error = redactEmails(e instanceof Error ? e.message : "unknown error");
    try {
      await db.insert(integrationEvents).values({ provider: "resend", eventId: `failed:${crypto.randomUUID()}`, type: "email.failed", payload: { ...base, error }, policyId: a.policyId, organizationId: organizationOfPolicy(a.policyId) });
    } catch {
      // Logging is best effort; the user's action already succeeded.
    }
    return { sent: false, error };
  }
}
