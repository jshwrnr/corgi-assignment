# Sandbox integration evidence

**Live in the app (best evidence):** log in as the broker → **Integrations**. Every Stripe webhook received (`checkout.session.completed`, `payment_intent.payment_failed`, `refund.created`, `charge.refunded`, …) and every Resend send (`email.sent` / `email.failed`) is listed with its id, linked policy and full payload. Rows created by the demo seed are labelled "Seeded demo data"; everything else came from Stripe or Resend.

**Screenshots to attach to the submission** (taken during development; retake on the live URL if you like):
1. Stripe Checkout page in USD with card and US bank account (Stripe test mode).
2. Billing after paying: "Thanks! Your payment is confirmed", statement row "Payment — card", Payments list with Paid / Failed ("Your card was declined.") / Refunded.
3. Integrations page with Stripe and Resend events.
4. Documents page showing an email, and the same email in the inbox.
5. Stripe Dashboard (test mode) → Payments and Developers → Events for the same ids.
6. Resend Dashboard → Emails for the same message ids.

**What is live vs simulated:** see the README table.
