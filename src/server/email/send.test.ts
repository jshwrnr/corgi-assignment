import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { integrationEvents } from "@/db/schema";
import { createTestDb } from "../test-db";
import { fakeMailer } from "./fake-mailer";
import { sendLogged } from "./send";

const email = { subject: "Hello", text: "Body", html: "<p>Body</p>" };

test("sends to the demo inbox and logs the Resend message id", async () => {
  const { db } = await createTestDb();
  const mailer = fakeMailer();
  const r = await sendLogged(db, mailer.mailer, { policyId: null, kind: "policy_issued", intendedTo: "ava@brightside.test", deliverTo: "inbox@example.com", email, idempotencyKey: "k1" });
  expect(r).toEqual({ sent: true, messageId: "msg_1" });
  expect(mailer.sent[0]).toMatchObject({ to: "inbox@example.com", subject: "Hello" });
  const [row] = await db.select().from(integrationEvents);
  expect(row).toMatchObject({ provider: "resend", eventId: "msg_1", type: "email.sent" });
  expect(row!.payload).toMatchObject({ kind: "policy_issued", intendedTo: "ava@brightside.test", deliveredTo: "demo inbox", subject: "Hello", text: "Body" });
  // The real inbox address is never stored (the app and its logs are shown to reviewers).
  expect(JSON.stringify(row!.payload)).not.toContain("inbox@example.com");
});

test("a failed send never throws and is logged with the reason", async () => {
  const { db } = await createTestDb();
  const mailer = fakeMailer({ fail: "Invalid API key" });
  const r = await sendLogged(db, mailer.mailer, { policyId: null, kind: "payment_received", intendedTo: "a@b.test", deliverTo: "inbox@example.com", email, idempotencyKey: "k2" });
  expect(r).toEqual({ sent: false, error: "Invalid API key" });
  const [row] = await db.select().from(integrationEvents).where(eq(integrationEvents.type, "email.failed"));
  expect(row!.payload).toMatchObject({ kind: "payment_received", error: "Invalid API key" });
});

test("error messages never reveal email addresses", async () => {
  const { db } = await createTestDb();
  const mailer = fakeMailer({ fail: "You can only send testing emails to your own email address (someone.private@gmail.com)." });
  const r = await sendLogged(db, mailer.mailer, { policyId: null, kind: "policy_issued", intendedTo: "a@b.test", deliverTo: "x@y.com", email, idempotencyKey: "k3" });
  expect(r.sent).toBe(false);
  const [row] = await db.select().from(integrationEvents).where(eq(integrationEvents.type, "email.failed"));
  expect(JSON.stringify(row!.payload)).not.toContain("someone.private@gmail.com");
});
