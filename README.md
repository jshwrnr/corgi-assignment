# Policyline

Commercial insurance policy administration, built for the Corgi work trial (**Track 1 · Policy administration**). Brief: [`BRIEF.md`](BRIEF.md). Decision log: [`docs/DECISIONS.md`](docs/DECISIONS.md).

**Live:** https://corgi-assignment-zeta.vercel.app · **Video:** _coming soon_

## What it does

Brokers issue commercial general liability policies, change coverage mid-term (endorsements), correct mistakes and cancel. Policyholders see their coverage, pay what's due and read a statement where every charge, payment and refund explains itself and links back to the action that caused it.

## Try it in 2 minutes

| Role | Email | Password |
| --- | --- | --- |
| Broker | `broker@policyline.test` | `demo-broker-2026` |
| Policyholder | `owner@mapleandrye.test` | `demo-owner-2026` |

_The guided walkthrough of the debrief scenario will go here._

## How the money works

- **Integer cents, half-up rounding once per ledger entry.**
- **Append-only ledger.** Balances, amounts due and statements are computed from it. Nothing financial is edited or deleted.
- **Daily proration:** `charge = round(annual × coveredDays / yearDays)`, where coverage runs from its effective date to the policy end (end date exclusive) and `yearDays` is the length of the year starting on the policy start date.
- **Corrections** reverse the charge currently in force and post a new charge from the corrected date, so the original and the correction both stay visible.
- **Overpayments** become an account credit that pays future charges; the broker can refund it.
- **Cancellation** is pro-rata: the unearned part of each coverage is credited, and anything paid beyond what was earned is refunded through Stripe.

Worked example (the debrief scenario): a policy runs Oct 1, 2026 → Oct 1, 2027 (365 days). Cyber ($1,200/yr) was recorded from Nov 1: $1,200 × 334/365 = **$1,098.08**, paid. Moving it a week earlier to Oct 25: $1,200 × 341/365 = **$1,121.10**, so the customer owes **$23.02** more. Moving it a week later instead (Nov 8) gives a **$23.01 credit**.

## How I made the complexity understandable

_To be filled in as the UI lands._

## Architecture

- `src/domain/` — every financial rule as pure, framework-free TypeScript (proration, endorsements, corrections, voids, cancellation, refund splitting, statements), with Vitest tests. Each function takes a policy snapshot and returns ledger-entry drafts plus a preview; it never touches the database.
- `src/db/` — Drizzle schema and a Neon WebSocket-pool client (so a reversal and its new charge are written in one transaction).
- `src/server/` — auth (signed session cookie), data access, server actions.
- `src/app/` — `/login`, `/broker/*` (broker only), `/portal/*` (policyholder only).

## Integrations: live vs simulated

| | Status |
| --- | --- |
| Neon Postgres | Live |
| Stripe (test mode): Checkout payments (card + US bank account), signed webhooks, refunds | **Live** (sandbox) |
| Resend: customer emails (policy issued, coverage added/corrected/removed, payment received, refund sent, cancelled) | **Live** (Resend test sender; all mail goes to one demo inbox because customers are fictional — each email names its intended recipient) |
| Demo clock, seeded users and pricing | Simulated |

Evidence: the broker's **Integrations** page lists every Stripe webhook and Resend send (with ids and payloads); the customer's **Documents** page shows each email.

## Decisions and trade-offs

See [`docs/DECISIONS.md`](docs/DECISIONS.md).

## Assumptions

- One product (commercial general liability) with a fixed price list.
- Policy terms of up to 12 months; pay in full.
- "Today" is US Eastern time.

## Edge cases handled

- Correcting the same endorsement more than once (always reverses the latest charge).
- Moving a date earlier (more owed) or later (credit).
- Cancelling before an endorsement started (its full charge is credited).
- Cancelling with unpaid premium (earned premium stays due).
- Leap-year terms, short terms, 1-day policies.
- Dates are time-zone-safe (tests run under several `TZ` values).

## What I'd build next

- Installments / payment plans.
- Fixing a wrong policy start date (cancel and rewrite).
- Short-rate cancellation as a configurable rule.
- Renewals, claims, broker commissions.

## Running locally

```bash
cp .env.example .env.local   # fill in DATABASE_URL, DATABASE_URL_UNPOOLED, SESSION_SECRET
npm install
npm run db:migrate
npm run db:seed
npm run dev
npm test
```

The Neon project was linked with `neon init`, which wrote the database URLs to `.env.local`.

## How I used AI

_To be filled in at the end._
