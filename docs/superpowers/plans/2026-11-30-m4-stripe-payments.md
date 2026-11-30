# Milestone 4 — Stripe Payments & Refunds Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** The policyholder pays the amount due through Stripe Checkout (test mode, card or US bank account), sees pending / processing / succeeded / failed, and every successful payment and refund lands in the ledger traceably. The broker can refund a credit; cancellation refunds automatically.

**Architecture:** Stripe calls sit behind a small `PaymentsGateway` interface (`src/server/stripe/gateway.ts`) so services are tested with a fake. Writes follow "record first, then call Stripe, then reconcile": a `payments` row is created `pending` before redirecting to Checkout; the webhook (`/api/stripe/webhook`, signature-verified, every event stored in `integration_events` with `event_id` UNIQUE) moves it to processing/succeeded/failed and posts the `payment` ledger entry exactly once. Refunds: `payments` row `direction = out` created, Stripe refund created with the same idempotency key, ledger `refund` entry posted when Stripe reports `succeeded` (immediately or via webhook).

**Tech Stack:** as M3 + `stripe` (Node SDK). Stripe Checkout (hosted) — no publishable key needed. Payment methods chosen with `allowed_payment_method_types: ["card", "us_bank_account"]` (Stripe removed `payment_method_types` for Checkout on 2026-09-30).

**Spec:** §5.7, §5.8, §7. M3 ledger: `.superpowers/sdd/2026-11-30-m3-policyholder-views/progress.md`.

## Global Constraints
- Only **succeeded** payments post a ledger `payment` entry (negative). Pending/processing/failed live in `payments` only and show as badges.
- At most one ledger `payment` entry per payment and one `refund` entry per refund (DB unique index on `ledger_entries(payment_id)` where not null).
- Webhooks are idempotent by Stripe `event.id`; out-of-order events can't regress a payment (`succeeded` and `failed` are terminal; `processing` never overwrites `succeeded`).
- Stripe calls never happen inside a DB transaction; every create carries an idempotency key.
- Pay is blocked while any payment on the policy is pending/processing; refund is blocked while any refund is pending.
- Owner can only pay their own policy; only brokers refund.
- Money amounts sent to Stripe are integer cents, USD.

## Review Focus
1. Same webhook delivered twice / out of order (succeeded before processing) → one ledger entry, final status succeeded.
2. Customer opens Checkout twice (two tabs) → second click reuses the open session instead of creating a second payment.
3. Balance changes between starting Checkout and paying (broker corrects a date) → the ledger records what was actually paid; any difference shows as due/credit.
4. Card declined → payment shows Failed with Stripe's reason; the customer can pay again.
5. Refund larger than paid, or with nothing paid → refused with a message.

### Task 1: Gateway, schema, events
Add `stripe`; `payments.stripe_checkout_session_id` (unique), `payments.failure_reason` already exists; unique index `ledger_entries_one_per_payment` on `payment_id`; `PolicyEventType` += `payment_succeeded | payment_failed | refund_succeeded`. `PaymentsGateway { createCheckoutSession(args) → { id, url }; createRefund(args) → { id, status } }`, real impl over Stripe SDK, `FakeGateway` for tests. Env: `STRIPE_SECRET_KEY` required at use time (not import).

### Task 2: Start checkout (owner)
`startCheckout(db, gateway, actor, { policyId, idempotencyKey }, { origin })` → owner-only for own policy; refuses `nothing_due`, returns the existing open session URL if a pending payment with a session exists, else creates a `payments` row (in, pending, amount = amount due), creates the session (metadata `paymentId`, `policyId`; `client_reference_id = paymentId`; success → `/portal/billing?checkout=success`, cancel → `/portal/billing?checkout=cancelled`), stores the session id. Tests with FakeGateway: creates once; reuse; nothing due; other owner forbidden; broker forbidden.

### Task 3: Webhook
Route `POST /api/stripe/webhook`: raw body → `stripe.webhooks.constructEvent` → `handleStripeEvent(db, event)`. Service stores the event (`integration_events`, skip duplicates), then:
- `checkout.session.completed`: `payment_status = paid` → succeed; `unpaid` (ACH) → processing; record payment intent id.
- `checkout.session.async_payment_succeeded` → succeed; `…async_payment_failed` → fail.
- `checkout.session.expired` → fail ("Checkout expired").
- `payment_intent.payment_failed` → fail with `last_payment_error.message` (unless already succeeded).
- `refund.created` / `refund.updated` / `charge.refunded` → reconcile refund rows by `stripe_refund_id`; `succeeded` → post `refund` entry.
Succeed = lock policy, mark payment succeeded (`succeeded_at`), post `payment` entry via `postChange` (event `payment_succeeded`, explanation "Payment by card ending 4242" / "Bank transfer", with Stripe ids in inputs), mark event processed. Tests: card paid → one entry; duplicate event → still one; ACH processing then succeeded; out-of-order (succeeded then processing) stays succeeded; failure reason stored; unknown session ignored but logged.

### Task 4: Payment UI
Billing: Pay button live (form → action → redirect to Checkout); banner after return (`?checkout=success` → "Thanks — we'll confirm your payment in a moment"); amount-due card shows "Payment of $X processing" and disables Pay while pending/processing; **Payments** list with status badges (Pending · Processing · Paid · Failed + reason), Stripe reference. Broker policy page shows the same list. Statement payment rows show the Stripe payment reference.

### Task 5: Refunds
`refundCredit(db, gateway, actor, { policyId, expectedCreditCents, idempotencyKey })` (broker): `allocateRefund` across succeeded incoming payments (refundable = amount − refunds out that are pending/succeeded), one `payments` out row + Stripe refund per part (idempotency key `${key}:${i}`), immediate `succeeded` → post `refund` entry; else wait for webhook. Cancellation: after `cancelPolicy` commits with `refundDueCents > 0`, call the same refund flow. Broker UI: "Refund credit" on the policy page with preview of the split. Tests: split across two payments; nothing paid → `nothing_to_refund`; stale credit → `stale_preview`; refund pending blocks another; webhook success posts once.

### Task 6: End-to-end in test mode, review, push
With `stripe listen --forward-to localhost:<port>/api/stripe/webhook`: pay with 4242 (succeeds), 4000 0000 0000 0002 (declined → Failed), US bank account test (Processing → Paid); correct a date after paying (+$23.02 due) and pay again; correct later (credit) and refund it; cancel a paid policy → automatic refund. Screenshots; full checks; fresh reviewer; one fix pass; report.
