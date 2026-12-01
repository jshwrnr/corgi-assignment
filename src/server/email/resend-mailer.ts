import { getEnv } from "@/env";
import type { Mailer } from "./mailer";

/** Resend's shared test sender: delivers only to the Resend account owner's address. */
const FROM = "Corgi Assignment <onboarding@resend.dev>";

export const resendMailer: Mailer = {
  async send(a) {
    const key = getEnv().RESEND_API_KEY;
    if (!key) throw new Error("RESEND_API_KEY is not set");
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": a.idempotencyKey },
      body: JSON.stringify({ from: FROM, to: [a.to], subject: a.subject, text: a.text, html: a.html }),
      signal: AbortSignal.timeout(10_000),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok || !body.id) throw new Error(body.message ?? `Resend returned ${res.status}`);
    return { id: body.id };
  },
};

/** Where demo emails actually go. */
export function demoInbox(): string | null {
  return getEnv().EMAIL_TO_OVERRIDE ?? null;
}
