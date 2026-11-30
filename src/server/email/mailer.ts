/** Sends one email. Resend implementation in ./resend-mailer, fake for tests in ./fake-mailer. */
export interface Mailer {
  send(args: { to: string; subject: string; text: string; html: string; idempotencyKey: string }): Promise<{ id: string }>;
}
