import { db } from "@/db";
import { makeNotifier } from "./notify";
import { demoInbox, resendMailer } from "./resend-mailer";

/** The app's notifier: real Resend, delivering to the demo inbox. Null when no inbox is configured. */
export function notifier() {
  const inbox = demoInbox();
  return inbox ? makeNotifier(db, resendMailer, inbox) : null;
}
