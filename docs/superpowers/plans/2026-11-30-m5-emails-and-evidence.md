# Milestone 5 — Emails (Resend) & Integration Evidence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** The policyholder is emailed (through Resend, live) when a policy is issued, a payment succeeds, coverage changes or is corrected (old vs new and the amount), and when the policy is cancelled / refunded. Every email is logged; the customer sees them on Documents; the broker sees every Stripe and Resend event on Integrations — the evidence for the brief's sandbox-integrations requirement.

**Architecture:** `Mailer` interface (`src/server/email/mailer.ts`) with a Resend implementation (plain `fetch`, `Idempotency-Key` header) and a fake. Templates are pure functions (`src/server/email/templates.ts`) returning `{ subject, text, html }`, built from the same domain copy the portal uses. `notify*` functions (`src/server/email/notify.ts`) load the policy view, render, send to `EMAIL_TO_OVERRIDE` (Resend's test sender only reaches the account owner) while stating the intended recipient, and log one `integration_events` row (`provider: resend`, `event_id` = Resend message id, or `failed:<uuid>` when sending failed). Emails are sent after the database change commits and never fail the action.

**Spec:** §7 (Resend), §10 (Documents, Integrations). M4 ledger: `.superpowers/sdd/2026-11-30-m4-stripe-payments/progress.md`.

## Global Constraints
- Sending never happens inside a DB transaction and never makes the user action fail; a failed send is logged with its error.
- Each notification is sent once per business event (payment receipt only when the payment actually transitions to succeeded; refund notice only when the refund transitions).
- Emails show amounts with the same formulas/sentences as the statement (`explanation.text`, `describeEventForCustomer`).
- No secrets or real personal data in the payload log beyond the configured override address.

## Review Focus
1. Resend down / bad key → action still succeeds; Integrations shows a failed send with the reason.
2. Stripe retries a success webhook → one receipt email.
3. Owner sees only their own emails on Documents; broker "View as customer" sees the same list.
4. Email copy for a correction is the balance-aware sentence (paid vs unpaid).
5. Integrations page with many events → newest first, readable payload.

### Task 1: Mailer + templates + log
Mailer (`send({ to, subject, text, html, idempotencyKey }) → { id }`), Resend impl, fake; templates for policy issued, endorsement added, date corrected, endorsement removed, payment received, refund sent, policy cancelled; `sendLogged(db, mailer, { policyId, kind, intendedTo, … })`. Tests: template content (amounts, sentences); logging on success and failure.

### Task 2: Wire notifications
`notifyPolicyIssued/EndorsementAdded/Corrected/Voided/Cancelled/PaymentReceived/RefundSent`; called from the actions (after commit) and from the webhook handler (only on real transitions — `succeed()`/`succeedRefund()` report whether they changed state). Tests: issuing sends one; duplicate success webhook sends one receipt; correction email uses the balance-aware sentence; mail failure doesn't throw.

### Task 3: Documents & Integrations pages
Documents (owner + View as customer): emails for the customer's policies, newest first, subject, date, "Sent to {intended} (delivered to the demo inbox)", expandable body. Integrations (broker): table of all integration events (provider badge, type, status processed/failed, linked policy, time, expandable JSON payload), filter by provider; header note on what's live vs simulated. Tests for the data functions (owner scoping).

### Task 4: Docs, live check, review
README "Integrations: live vs simulated", DECISIONS entry; live send of each email type to the inbox; screenshots; full checks; reviewer; fix pass; push.
