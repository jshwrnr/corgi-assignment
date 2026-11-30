# Policy Administration Platform — Design

**Date:** 2026-11-30
**Track:** Corgi work trial, Track 1 · Policy administration (brief: `/BRIEF.md`)
**Deadline:** Wed 2 Dec 2026, 08:44 Asia/Jerusalem

## 1. Intent

A 48-hour work trial for Corgi, an AI-native insurance carrier. Reviewers will log in as a broker and as a policyholder, run the core workflow, and — in a live debrief — change an endorsement's effective date and ask "how did the app arrive at this amount, and what does the customer see?"

The scoring weights tell us where effort goes: understanding the financial problem (30), working app (25), sandbox integrations (20), live debrief (15), engineering judgment (10). So the product's job is to **make money traceable and understandable**: every number on screen must trace to the action and payment record behind it, and the debrief scenario must work perfectly in both directions (date moved earlier or later).

## 2. Goals, non-goals, anti-goals

**Goals**
- Broker: create a customer, issue a policy, add an endorsement mid-term, correct mistakes (see §6), cancel with refund.
- Policyholder: see coverage, pay the amount due via Stripe, read a statement where every line explains itself.
- Two real sandbox integrations (Stripe test mode, Resend), with an event log as evidence.
- Debrief scenario works live, with original charge and correction both visible.

**Non-goals (listed in README as "what I'd build next")**
- Installments / payment plans (pay-in-full only).
- Claims, renewals, broker commissions, quotes, certificates.
- Fixing a wrong *policy* start date in place (industry practice is cancel-and-rewrite; documented, not built).
- Short-rate cancellation (documented as the alternative; pro-rata implemented).
- Multiple products, rating engines, taxes/fees.

**Anti-goals (failure even if it "works")**
- Any amount the reviewer can't trace back to an action and a formula.
- Mutating or deleting a past financial record.
- A correction that only works once, or only in one direction.
- Copying Corgi's brand (name, logo, illustrations).

## 3. Constraints

- Stack (fixed by Josh): Next.js App Router + TypeScript strict, Tailwind + shadcn/ui, Postgres on Neon via Drizzle ORM + drizzle-kit migrations, Zod, react-hook-form, date-fns, Vitest. Deploy on Vercel.
- USD, fictional data, test credentials only. No real money.
- Submission: deployed URL, demo credentials for both roles, repo with track + **dated decision log** (`docs/DECISIONS.md`), ≤5-min video, sandbox evidence.

## 4. Approaches considered

| Decision | Options | Chosen | Why |
|---|---|---|---|
| Financial record | (a) mutable totals on policy, (b) append-only ledger, balances derived | **(b)** | Traceability is the whole brief; corrections must keep the original visible. |
| Fixing a wrong endorsement date | (a) edit the charge in place, (b) reversal entry + new charge | **(b)** | Industry never edits past transactions (Guidewire/Salesforce "out-of-sequence endorsement" reprices via new transactions). Keeps history. |
| Customer overpaid (e.g. date moved later after payment) | (a) auto-refund to card immediately, (b) hold as account credit, apply to future charges, broker can refund | **(b)** | Matches industry "unapplied funds → apply or disburse" (Guidewire BillingCenter) and state rules like Illinois (credit shown on next statement, refunded if not used). Easier to explain live. |
| Payment collection | Stripe test mode vs Vercel Labs `emulate` local Stripe | **Stripe test mode** | 20 points are for *sandbox* integrations; an emulator counts as simulated. Test-mode rate limits (~25 req/s) are irrelevant at our volume. |
| Payment terms | pay-in-full vs installments | **pay-in-full** | Brief doesn't ask for installments; they'd muddy the debrief math. |

## 5. Domain model & money rules

### 5.1 Money
- Integer cents everywhere. Round half-up at each ledger entry. Store formula inputs on the entry.
- **Sign convention:** `amount_cents` is from the customer's point of view: **positive = customer owes more** (charges, refunds paid out), **negative = customer owes less** (payments, credits, reversals of charges).
- **Balance** = sum of all ledger entries for the policy. `balance > 0` → amount due. `balance < 0` → account credit. Never stored; always computed.

### 5.2 Product & pricing (my call — documented in DECISIONS.md)
One product: **Commercial General Liability** for small businesses. Fixed catalog of annual premiums:

| Coverage | Kind | Limit (per occurrence / aggregate) | Deductible | Annual premium |
|---|---|---|---|---|
| General Liability | base, required | $1M / $2M | $1,000 | $1,800 |
| Hired & Non-Owned Auto | add-on | $1M | $0 | $420 |
| Cyber Liability add-on | add-on | $250K / $250K | $2,500 | $1,200 |
| Increased Limits | add-on | raises GL to $2M / $4M | — | $600 |

Limits and deductibles are display data (shown in the coverage table); they don't affect pricing.

Prices are placeholders; builder may adjust. Add-ons can be included at issuance or added later by endorsement. Each coverage can appear at most once on a policy at a time.

### 5.3 Proration (day-count convention)
- **Term length (decided with Josh):** the broker picks start and end dates (the brief says so); end date **defaults to start + 12 months** and can be shortened. Max 12 months, min 1 day.
- Term = policy `start_date` (inclusive) → `end_date` (exclusive). All dates are plain calendar dates (Postgres `date`, no time or time zone) so they can't shift by a day between browser and server.
- `yearDays` = days from `start_date` to `start_date + 1 year` (365 or 366). This is the "year" the annual premium is priced over.
- A coverage line with effective date `e` covers `[e, end_date)`; `coveredDays = end_date − e`.
- `charge = roundHalfUp(annualPremiumCents × coveredDays / yearDays)`.
- So a full 12-month term costs exactly the annual premium (leap years included), and a 6-month term costs about half.

### 5.4 Ledger entry types
`premium_charge`, `endorsement_charge`, `correction_reversal`, `correction_charge`, `void_reversal`, `cancellation_credit`, `payment`, `refund`.

Each entry: `id, policy_id, type, amount_cents (signed), reverses_entry_id, policy_event_id, payment_id, coverage_line_id, effective_on (as-of/business date), created_at (real wall-clock), created_by, explanation (JSON: formula, inputs, human-readable text)`.

Two dates on every entry: `effective_on` is the business date under the demo clock (§8); `created_at` is real time. Statements sort by `effective_on`, then `created_at`.

### 5.5 Endorsements
- Add an add-on mid-term with effective date `e`, where `start_date ≤ e < end_date` and the policy is active.
- Posts one `endorsement_charge` for `[e, end_date)`.
- UI term: "endorsement".

### 5.6 Corrections (both reuse one reversal mechanism)

**A. Change an endorsement's effective date** (the debrief scenario)
- Find the endorsement's **charge currently in force** — the latest charge for that coverage line that hasn't been reversed. That may be the original `endorsement_charge` or a previous `correction_charge`.
- Post `correction_reversal` = −(that charge), with `reverses_entry_id` → that charge.
- Post `correction_charge` = recomputed charge from the new date.
- Both linked to one `endorsement_corrected` policy event with a required reason and before/after dates.
- Net change = new − old. Earlier date → more owed. Later date → credit.
- Repeatable: correcting again reverses the previous `correction_charge`, never the original twice.
- Validation: new date within term; differs from current; policy not cancelled.
- Rounding note: net = round(new) − round(old), which can differ by 1¢ from round(annual × deltaDays / yearDays). The explanation shows both charges explicitly so the net is self-evident.

**B. Void an endorsement added by mistake**
- Post `void_reversal` = −(charge currently in force) for that line; mark the line voided (coverage removed from its effective date, i.e. "flat").
- Linked to an `endorsement_voided` event with required reason.
- Not allowed on the base coverage, on already-voided lines, or on cancelled policies.

**C. Wrong policy start date** — not built. Documented: cancel flat and reissue.

### 5.7 Payments & credit balance
- **Amount due** = `max(0, balance)`. **Credit** = `max(0, −balance)`.
- Only **succeeded** payments post a `payment` ledger entry (negative). Pending/processing and failed payments live in the `payments` table only and show as status badges.
- While a payment is pending/processing, the Pay button is disabled and the amount-due card shows "Payment of $X processing."
- A credit automatically offsets future charges (it's just a negative balance).
- **Broker "Refund credit"**: refunds the full credit via Stripe, split across the policy's succeeded payments newest-first, each capped at that payment's remaining refundable amount. One `refund` ledger entry (positive) per Stripe refund, posted when Stripe reports it succeeded. While any refund is pending, further refunds are blocked.

### 5.8 Cancellation (pro-rata)
- Broker picks a cancellation date `c` with `start_date ≤ c < end_date`.
- For every coverage line's charge currently in force, post `cancellation_credit` = −roundHalfUp(annual × unearnedDays / yearDays), where `unearnedDays = end_date − max(c, line effective date)` (and 0 if the line was voided). A line that hadn't started yet by `c` gets a credit equal to its full charge.
- After credits, if balance < 0, refund that amount automatically via Stripe (same splitting rule as §5.7). If balance > 0, the customer still owes the earned-but-unpaid premium, shown as amount due.
- This equals "refund = paid − earned, if positive". Short-rate documented as the alternative.
- After cancellation: no endorsements, corrections, or voids.

### 5.9 Worked example (illustrative — for tests and seed)
Policy 2026-10-01 → 2027-10-01 (365 days). Cyber add-on ($1,200/yr) recorded effective 2026-11-01: 334 days → $1,098.08. Customer pays. Three weeks later the broker corrects to 2026-10-25: 341 days → $1,121.10. Statement shows original $1,098.08 (kept, marked reversed), reversal −$1,098.08, new charge $1,121.10, net **+$23.02 due**, with the reason. Moving it later instead (e.g. 2026-11-08, 327 days → $1,075.07) yields a **$23.01 credit**.

## 6. Data model (tables)
`users` (email, password hash, role: broker|owner, customer_id for owners), `customers` (business name, contact, email), `policies` (customer, number, start, end, status, cancelled_on), `coverage_catalog`, `coverage_lines` (policy, coverage, effective date, status active|voided, source issuance|endorsement), `ledger_entries` (§5.4, append-only), `payments` (direction in|out, stripe ids, amount, status pending|processing|succeeded|failed, failure reason), `policy_events` (type, actor, before/after JSON, reason, effective_on, created_at), `integration_events` (provider, event_id UNIQUE, type, payload, received_at, processed_at, related ids), `settings` (as-of date).

A customer may have several policies in the data model; the seed and demo use one.

## 7. Integrations

**Idempotency (no double charges)**
- Every money-moving action (create payment, refund credit, cancellation refund, confirm correction/void/endorsement) carries an idempotency key generated when the form/preview opens. The server stores it with a unique constraint; a repeat request returns the first result instead of acting twice.
- The same key is passed to Stripe as `Idempotency-Key` on PaymentIntent and Refund creation.
- Webhooks are idempotent by Stripe `event_id` (below). Buttons disable while submitting.

**Stripe (live, test mode)**
- Policyholder pays the amount due with the Payment Element; card and `us_bank_account` (ACH test) enabled so "processing" is demonstrable. Card 4000 0000 0000 0002 demonstrates "failed".
- Webhook endpoint verifies signature (raw body), stores every event in `integration_events`, skips duplicates by `event_id`, then updates payment status and posts ledger entries.
- Refunds via the Refunds API (credit refunds and cancellation).
- Keys can be provisioned with `vercel integration add stripe`.

**Resend (live, sandbox sender)**
- Emails: policy issued (summary), payment receipt, endorsement / correction / void notice (old vs new and the amount), cancellation & refund.
- Without a verified domain, Resend only delivers to the account owner's address → `EMAIL_TO_OVERRIDE` redirects all mail there; the intended recipient is shown in the email and the log.
- Each send logged in `integration_events` with the Resend message id. Policyholder "Documents" page lists these emails.

**Simulated:** the demo clock, seeded users/customers, pricing. README states live vs simulated explicitly.

Neon: use the pooled/WebSocket driver (`@neondatabase/serverless` Pool) so a reversal and its new charge are written in one transaction; the HTTP driver can't do interactive transactions.

## 8. Demo clock ("as-of date")
- A single global as-of date stored in `settings`, broker-settable on Settings, shown in the header for both roles, with "reset to today". Default = today.
- It drives: default dates in forms, validation ("not in the future" where relevant), `effective_on` on new ledger entries/events, and "earned to date" displays. Proration math uses coverage dates only, never the clock.
- Lets the debrief jump "three weeks later" without waiting.

### 8.1 Shared demo & reset
- The deployed app is one shared instance with shared demo credentials (the brief asks for "demo credentials for both roles"). Reviewers may change data before the debrief.
- **Seed cases:** (1) the debrief scenario — policy paid, Cyber endorsement paid, not yet corrected; (2) a customer whose payment failed (card 4000 0000 0000 0002) with amount still due; (3) a cancelled policy with its pro-rata credit and refund. Each seeded owner has demo credentials.
- **"Reset demo"** (broker Settings, confirm dialog): wipes app data and re-runs the seed — and resets the as-of date to the scenario's starting point. Records already in Stripe and Resend dashboards remain (can't be rolled back); the app's `integration_events` log is kept so sandbox evidence survives, though rows pointing at deleted policies show as "from a previous demo".
- Seeded payments for the demo scenario are created as real Stripe test-mode payments where practical (builder's call), otherwise marked as seeded in their explanation.

## 9. Auth & roles
- Seeded demo users with email + password (hashed); signed httpOnly session cookie. Login page shows demo credentials for both roles.
- Broker sees all customers/policies and has all actions. Owner sees only their business, can pay and view. Role checks on the server for every route and action.
- **Creating a customer creates their login.** The broker enters the business and contact email; the app creates an owner user with a generated password and shows the credentials to the broker once (copyable). This stands in for the real-world email invite, since sandbox Resend only reaches one inbox. The seeded demo owner also exists for the quick path.
- **"View as customer"** (broker only): a button on the policy/customer page that renders the owner's screens (coverage, statement, amount due, documents) read-only for that customer, with a banner "Viewing as <Business> · Exit". No pay button or actions in this mode. Server enforces read-only.

## 10. UX

Effort split: ~50% of the work goes to making money understandable.

**Look (observed on Corgi's portal, 2026-11-30; notes in `.context/corgi-design-notes.md`)**
- shadcn `Sidebar` `variant="inset"` + `SidebarInset`. Header: switcher showing business + role. Group label "INSURANCE" with lucide icons. Footer: user avatar + name + email.
- Top bar: `SidebarTrigger`, `Breadcrumb` ("Insurance › Page"), as-of date chip, orange pill primary action ("New policy" for broker, "Pay $X" for owner when due).
- Tokens: background `#f4f4f4`, card `#fff`, foreground `#313131`, primary/ring `#ff5c00`, muted `#f5f5f5`, muted-foreground `#777`, border/input/accent `#ececec`, sidebar `#f9f9f9`, sidebar-accent `#f2f2f2`, radius `0.625rem`.
- Type: Inter body; Switzer (free, Fontshare) for headings — 32px, weight 500, tracking −0.8px. Titles with one orange word: "Your **Coverage.**", "Your **Statement.**".
- Pill buttons (`rounded-full`). White `rounded-2xl` cards, no border/shadow. Empty states: round gray icon chip, bold title, two muted lines, pill CTA, optional tiny footnote. Warm, short, plain copy.
- Neutral app name, no Corgi name/logo/illustrations.
- shadcn components: button card input label form select table tabs badge dialog sheet tooltip alert sonner skeleton separator dropdown-menu calendar popover **sidebar breadcrumb avatar**.

**Navigation**
- Owner: Coverage · Endorsements · Billing (statement) · Documents. (Corgi's Quotes/Renewal/Certificates/Claims deliberately left out.)
- Broker: Customers · Policies · Integrations · Settings.

**Key screens**
- **Policy page** (both roles; broker gets actions): coverage table (line, effective date, annual premium, charge, status), status, term, timeline of events.
- **Statement**: ledger rows with date, description, amount, running balance. Each row expands to the plain-English calculation ("Cyber add-on, $1,200/yr × 334 of 365 days = $1,098.08") and links to the event and payment. Corrections and voids are grouped: original (struck through but visible), reversal, new charge, net, reason.
- **Amount due card**: amount, "why" breakdown, Pay button, processing state; or a credit card ("You have a $23.01 credit") with explanation.
- **Payment status badges**: pending / processing / succeeded / failed.
- **Broker correction flow**: pick endorsement → new date → live preview (old vs new charge, net difference, exactly what the customer will see) → required reason → confirm.
- **Void flow**: same shape, preview of full reversal.
- **Cancellation flow**: date → preview per-line credits + refund → confirm.
- **Refund credit**: preview amount and which payments it's split across → confirm.
- **Integrations page** (broker): event log table (provider, type, status, related policy, time, payload drawer).
- Empty / loading / error states, inline validation, tooltips for insurance terms (endorsement, earned/unearned premium, pro-rata).

## 11. Engineering

- All domain math in `src/domain/` as pure, framework-free functions, with thorough Vitest tests: debrief numbers (§5.9), date earlier, date later, repeated correction, correction after payment, void, cancellation after endorsement + correction, cancellation before an endorsement's effective date, credit refund splitting, leap-year term, short (e.g. 6-month) term, 1-day edge cases, rounding, idempotent repeat requests.
- Server actions / route handlers call domain functions and write ledger entries + events in one DB transaction.
- Env validation with Zod. `.env.example`: `DATABASE_URL, STRIPE_SECRET_KEY, NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY, STRIPE_WEBHOOK_SECRET, RESEND_API_KEY, SESSION_SECRET, EMAIL_TO_OVERRIDE`.
- README sections: what it does · try it in 2 minutes (demo creds) · how the money works · **how I made the complexity understandable** · architecture · integrations live vs simulated · decisions & trade-offs · assumptions · **edge cases handled** · what I'd do next · running locally · how I used AI.
- Decision log note: Corgi itself sells direct (no broker), but the brief defines a Broker role, so we follow the brief.
- tsconfig `strict` + `noUncheckedIndexedAccess`; scripts `db:generate, db:migrate, db:seed, test, lint, typecheck`. Commit small and often.
- Neon project is already linked (`neon.ts`, `.neon/`, `.env.local` with `DATABASE_URL` pooled + `DATABASE_URL_UNPOOLED` direct). Use direct for drizzle-kit migrations. Merge Neon's `package.json` deps into the Next.js scaffold.
- Housekeeping: `BRIEF.md` already exists at repo root (don't recreate in docs/). Fix `CLAUDE.md`, which points to a non-existent `@ASSIGNMENT.md` → `@BRIEF.md`.

## 12. Milestones
After each: tests + typecheck, commit, stop and report.

1. Scaffold, docs (`docs/DECISIONS.md` seeded with today's decisions, README skeleton), schema + migrations, `src/domain/` + tests, app shell + login with seeded users, **first Vercel deploy (green) so deploys never break at the end**.
2. Broker flows: customer (+ login creation), issue, endorse, correct date, void, cancel (with previews), view as customer.
3. Owner views + statement.
4. Stripe payments, webhooks, refunds (credit refund + cancellation refund).
5. Resend emails + Integrations page.
6. Seed a ready-made debrief scenario + Reset demo, deploy to Vercel, polish, README, video.

## 13. Left to the builder
- Exact copy, icons, and component composition within the look above.
- Internal file/module layout beyond `src/domain/`.
- Session implementation details (library vs hand-rolled signed cookie).
- Policy number format; seed data names (fictional).
- Exact catalog prices (keep round, documented).
