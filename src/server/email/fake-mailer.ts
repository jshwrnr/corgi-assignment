// Test-only stand-in for Resend.
import type { Mailer } from "./mailer";

export function fakeMailer(opts: { fail?: string } = {}) {
  const sent: Parameters<Mailer["send"]>[0][] = [];
  const mailer: Mailer = {
    async send(a) {
      if (opts.fail) throw new Error(opts.fail);
      sent.push(a);
      return { id: `msg_${sent.length}` };
    },
  };
  return { mailer, sent };
}
