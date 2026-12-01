# Sandbox integration evidence

**Live in the app (best evidence):** log in as the broker → **Integrations**. Every Stripe webhook received (`checkout.session.completed`, `payment_intent.payment_failed`, `refund.created`, `charge.refunded`, …) and every Resend send (`email.sent` / `email.failed`) is listed with its id, linked policy and full payload. Rows created by the demo seed have event ids starting `evt_seed_`; everything else came from Stripe or Resend.

## Screenshots from the live app

Taken on https://corgi-assignment-zeta.vercel.app on Nov 30, 2026 (demo clock Nov 22, 2026), in [`docs/evidence/`](evidence/):

| File | Shows |
| --- | --- |
| [`01-broker-policy-maple-rye.jpg`](evidence/01-broker-policy-maple-rye.jpg) | Broker view of the debrief policy: GL $1,800.00 + Cyber add-on from Nov 1 $1,098.08, paid, $0.00 due |
| [`02-correction-preview-oct25.jpg`](evidence/02-correction-preview-oct25.jpg) | Fix effective date → Oct 25: $1,098.08 → $1,121.10, net +$23.02, and the sentence the customer will see (preview, not confirmed) |
| [`03-integrations-log.jpg`](evidence/03-integrations-log.jpg) | Integrations log: Stripe webhooks and Resend sends with status and payloads; seeded rows labelled |
| [`04-customer-statement-formula.jpg`](evidence/04-customer-statement-formula.jpg) | Customer statement with a row expanded to its formula, source action and ledger entry |
| [`05-cancellation-prorata-refund.jpg`](evidence/05-cancellation-prorata-refund.jpg) | Harbor Point cancellation: unearned premium per coverage (273 of 365 days) and the $1,660.44 Stripe refund |
| [`06-declined-card-failed.jpg`](evidence/06-declined-card-failed.jpg) | Brightside: payment Failed with Stripe's reason "Your card was declined.", $1,800.00 still due |

## Still to capture

1. Stripe Checkout page in USD with card and US bank account (Stripe test mode).
2. Billing after a real test payment: "Thanks! Your payment is confirmed", statement row "Payment — card", Paid badge.
3. Documents page showing an email, and the same email in the inbox.
4. Stripe Dashboard (test mode) → Payments and Developers → Events for the same ids.
5. Resend Dashboard → Emails for the same message ids.

**What is live vs simulated:** see the README table.
