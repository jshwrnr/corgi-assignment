# Corgi Assignment

Commercial insurance policy administration, built for the Corgi work trial — **Track 1 · Policy administration**. Brief: [`BRIEF.md`](BRIEF.md) · Decision log: [`docs/DECISIONS.md`](docs/DECISIONS.md) · Design: [`docs/superpowers/specs/2026-11-30-policy-admin-design.md`](docs/superpowers/specs/2026-11-30-policy-admin-design.md)

**Live:** https://corgi-assignment-zeta.vercel.app · **Video:** _link in the submission_

## What it does

A broker issues commercial general liability policies, adds coverage mid-term (endorsements), corrects mistakes and cancels with a pro-rata refund. The policyholder sees their coverage, pays through Stripe and reads a statement where every charge, payment and refund shows its calculation and links back to the action behind it. Both roles see the same numbers, computed from one append-only ledger.

## Try it in 2 minutes

| Role | Email | Password |
| --- | --- | --- |
| Broker | `broker@harborlane.test` | `demo-broker-2026` |
| Policyholder (Maple & Rye Bakery) | `owner@mapleandrye.test` | `demo-owner-2026` |

Other seeded owners (same password): `owner@brightside.test` (card declined, $1,800 due), `owner@harborpoint.test` (cancelled and refunded).

**The debrief scenario, ready to run.** Harbor Lane's demo clock is set to **Nov 22, 2026** (each organization has its own). Maple & Rye's policy (Oct 1, 2026 → Oct 1, 2027) was paid on Oct 1, and a Cyber add-on recorded from **Nov 1** was paid on Nov 1 — three weeks ago.

1. Log in as the **broker** → Policies → **Maple & Rye** → Cyber add-on **⋯ → Fix effective date** → **Oct 25, 2026**, add a reason.
   The dialog shows recorded vs corrected ($1,098.08 → $1,121.10), the **net change +$23.02**, and the exact sentence the customer will see. Try any other date: a later date shows a credit instead.
2. Confirm. The ledger keeps the original charge (struck through), then the reversal and the new charge; History records who, when and why.
3. **View as customer** (or log in as the policyholder) → Billing: amount due **$23.02**, "Why this amount", and a grouped "Start date corrected" entry. Every row opens to its formula and source. Pay it with test card `4242 4242 4242 4242`.
4. If the date moved later, use **Refund credit** on the policy to send the credit back through Stripe.

Settings → **Reset demo** rebuilds Harbor Lane Insurance's three businesses and puts its clock back to Nov 22 (the Integrations log, and any organization you create, are kept). It waits if a real payment or refund is still being processed by Stripe.

Brokers can create more organizations from the sidebar's organization menu and switch between them; each has its own customers, policies and billing. Policyholders have the same menu for their businesses: a new one appears in their broker's Customers list, ready to insure.

## How the money works

- **Integer cents**, rounded half-up once per ledger entry, with integer arithmetic.
- **Append-only ledger.** Balance, amount due, statements and "why this amount" are always computed from it. A database trigger refuses any update or delete of a ledger entry (Reset demo is the one, transaction-local exception). Each entry keeps two dates: the day it was posted and, for charges, the coverage start date its amount was computed from.
- **Daily proration:** `charge = round(annual × coveredDays ÷ yearDays)`. Coverage runs from its effective date to the policy end (end date exclusive); `yearDays` is the length of the year starting on the policy start date (365, or 366 across Feb 29), so a full term costs exactly the annual premium.
- **Endorsements** are charged from their effective date to the end of the term.
- **Corrections never edit history.** Fixing an effective date reverses the charge currently in force and posts a new charge from the corrected date, with the reason. It works earlier or later, and repeatedly (it always reverses the latest charge; a database index forbids reversing one charge twice).
- **Overpayment becomes a credit** that pays future charges; the broker can refund it through Stripe.
- **Cancellation is pro-rata:** each coverage's unearned days are credited; anything paid beyond the earned premium is refunded automatically through Stripe (short-rate is the documented alternative).

**Worked example (the debrief).** Term Oct 1, 2026 → Oct 1, 2027 = 365 days. Cyber $1,200/yr from Nov 1: 334 days → $1,200 × 334 ÷ 365 = **$1,098.08**. Corrected to Oct 25: 341 days → **$1,121.10**. Net = $1,121.10 − $1,098.08 = **+$23.02**. Moved to Nov 8 instead: 327 days → $1,075.07 → **$23.01 credit**. (A week is 7 × $1,200 ÷ 365 ≈ $23.01; the 1¢ difference comes from rounding each charge separately, and the statement shows both charges so the net is self-evident.)

## How I made the complexity understandable

- **Preview before every money change.** Each broker action runs the same domain code in the browser and shows the exact entries it will post; the server re-plans and refuses if the numbers changed since ("stale preview").
- **"What the customer will see."** The correction dialog shows the sentence the policyholder will read, aware of their balance ("you owe $23.02 more" vs "you have a $23.01 credit").
- **Statements that explain themselves.** Every row expands to its calculation, formula and the action (and Stripe reference) behind it; corrections, removals and cancellations are grouped with their reason and net change; reversed charges stay visible, struck through.
- **"Why this amount."** The amount due is broken into premium per coverage, credits, payments and refunds, always summing to the ledger balance.
- **Plain language first.** Warm copy, tooltips for insurance terms, designed empty and error states, and the Corgi-style layout (shadcn inset sidebar, one orange accent).

## Architecture

```
src/domain/     pure TypeScript money rules (proration, endorsement, correction, void, cancellation,
                refund split, statement, breakdown, customer sentences) — no framework, no DB
src/server/     services (validate → lock policy row → load snapshot → domain plan → write ledger + event),
                auth, Stripe gateway + webhook handler, Resend mailer + notifications, demo seeding
src/app/        /login · /broker/* (broker only) · /portal/* (policyholder only) · /api/stripe/webhook
src/db/         Drizzle schema + migrations (Neon Postgres)
```

Every ledger write runs in one transaction with `SELECT … FOR UPDATE` on the policy, is idempotent by key (double clicks post once), and carries the event that caused it. Services are tested against an in-memory Postgres (PGlite) with the real migrations; the domain has its own unit tests. Run `npm test`; `npm run test:tz` reruns the date and money tests in four time zones.

## Integrations: live vs simulated

| | Status |
| --- | --- |
| **Stripe** (test mode): Checkout payments (card + US bank account), signed webhooks, refunds | **Live** (sandbox) |
| **Resend**: customer emails (issued, coverage added / corrected / removed, payment received, refund sent, cancelled) | **Live** (Resend's test sender; all mail goes to one demo inbox because customers are fictional — each email names its intended recipient) |
| Neon Postgres | Live |
| Demo clock, seeded customers and their seeded payments (`pi_seed_…`), price list | Simulated |

Evidence: the broker's **Integrations** page lists every Stripe webhook and Resend send with ids and payloads (seeded rows have ids starting `evt_seed_`); the customer's **Documents** page shows each email. See [`docs/EVIDENCE.md`](docs/EVIDENCE.md).

## Decisions and trade-offs

See [`docs/DECISIONS.md`](docs/DECISIONS.md). Highlights: append-only ledger with reversals; account credit (not automatic refund) for overpayment, following carrier "unapplied funds" practice; pro-rata cancellation; Stripe Checkout in USD; one shared demo with Reset.

## Assumptions

- One product (Commercial General Liability) with a fixed price list: General Liability $1,800/yr (required), Hired & Non-Owned Auto $420/yr, Cyber $1,200/yr, Increased Limits $600/yr. Limits and deductibles are shown but don't change the price.
- Policy terms of up to 12 months (default 12); pay in full.
- "Today" is US Eastern time; coverage dates are plain calendar dates.
- Roles follow the brief (broker and policyholder), although Corgi itself sells direct.

## Edge cases handled

- Correcting the same endorsement repeatedly (always reverses the latest charge) and in either direction.
- Corrections after payment (amount due or credit), voiding coverage added by mistake, re-adding it later.
- Cancelling before an endorsement started (its full charge is credited); cancelling with unpaid premium (earned premium stays due).
- Leap-year and short terms; 1-day policies; time-zone-safe dates (`npm run test:tz` runs the date and money tests from UTC−8 to UTC+14).
- Two brokers changing the same policy (row lock + stale-preview check); double-clicks (idempotency keys, scoped to the user, action and policy).
- Stripe: duplicate and out-of-order webhooks (including a bank failure reported before the session's), a crash mid-webhook (reprocessed on retry), declined cards, abandoned or outdated checkout pages (closed before a new one opens, and whenever a broker adds, re-dates or removes coverage or cancels — no double payment, no paying an old amount), money arriving after cancellation (refunded automatically), a refund call that times out (resent with the same Stripe key — never refunded twice), a crash between cancelling and refunding (the refund is recorded with the cancellation and can be resent), refunds split across payments.
- Emails never block or fail an action; a failed send is logged.
- Password guessing: an address is refused for 15 minutes after 10 failed sign-ins for one email (50 in total), so a public demo login can't be locked for everyone; unknown emails take as long as wrong passwords.
- A deployment missing its Stripe or Resend settings refuses to start instead of leaving payments pending.

## What I'd build next

1. Installments / payment plans.
2. Fixing a wrong policy start date (cancel and rewrite as one flow).
3. Short-rate cancellation as a configurable rule; minimum earned premium.
4. Renewals, claims, broker commissions.
5. Inviting other brokers to an organization (today you're a member of the ones you create).
6. Per-reviewer demo workspaces instead of one shared demo.
7. Broker approval when a policyholder adds a business (today it goes straight onto the broker's Customers list), and invites instead of passwords shown once.
8. Expiring old idempotency keys and sign-in attempts (today they're kept; harmless at demo volume).

## Running locally

```bash
cp .env.example .env.local   # DATABASE_URL, DATABASE_URL_UNPOOLED, SESSION_SECRET, Stripe and Resend test keys
npm install
npm run db:migrate
npm run db:seed              # broker + three demo businesses
npm run dev
npm test
stripe listen --events checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed,checkout.session.expired,payment_intent.payment_failed,refund.created,refund.updated --forward-to localhost:3000/api/stripe/webhook
```

## How I used AI

I built this with Claude Code as a pair: we agreed the design and every money rule up front (`docs/superpowers/specs/`), wrote a plan per milestone (`docs/superpowers/plans/`), and implemented test-first. After each milestone an independent AI reviewer read the whole diff; its findings (for example a webhook retry that could lose a payment, and a reused checkout page that could charge an outdated amount) were fixed with a failing test first. I made the product decisions (overpayment handling, which corrections to support, term length, what to leave out), checked the numbers by hand, and ran every flow against Stripe and Resend in test mode.
