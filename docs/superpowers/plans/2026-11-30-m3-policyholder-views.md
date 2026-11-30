# Milestone 3 — Policyholder Views Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** The policyholder can see their coverage, every coverage change in plain English, and a statement where every row explains its calculation and links back to the action behind it — and the broker can open exactly those screens read-only with "View as customer".

**Architecture:** Pure view-model functions in `src/domain/` (statement grouping, amount-due breakdown, customer-facing sentences), one server data function `getCustomerPortal(db, viewer, customerId)` (owner → own business only; broker → any), and shared server components in `src/components/portal/` rendered by both `/portal/*` (owner) and `/broker/customers/[id]/view/*` (broker, read-only banner).

**Tech Stack:** as M2. **Spec:** `docs/superpowers/specs/2026-11-30-policy-admin-design.md` §9–§10. M2 ledger: `.superpowers/sdd/2026-11-30-m2-broker-flows/progress.md`.

## Global Constraints
- Everything in M1/M2 Global Constraints holds.
- Policyholder screens never show broker actions; "View as customer" renders the same components with `readOnly` (no Pay button; banner "Viewing as {Business} · Exit").
- Owner data is always filtered by `session.customerId`; broker view validates the customer exists.
- Every statement row shows: date, plain label, amount, running balance; expanding shows `explanation.text`, the formula, and links/labels for the action (event) and payment behind it.
- Correction/void/cancellation rows are grouped with the reason; reversed originals stay visible, struck through.
- Copy is warm, short, second person ("your Cyber add-on").

## Review Focus
1. Owner opens another customer's portal URL or the broker view route → redirected/404. Pinned in Task 2.
2. A customer with no policy, or a cancelled policy → designed empty/cancelled states, no crash. Pinned in Task 2 + Task 3 UI.
3. Breakdown totals ≠ ledger balance → never: `amountDueBreakdown` total must equal `computeBalance`. Pinned in Task 1.
4. Corrections done twice → both groups shown, each with its own reason and net. Pinned in Task 1.
5. Amounts shown to the customer differ from the broker's view → same domain functions; checked in Task 4 walkthrough.

---

### Task 1: View models (domain)
**Files:** Create `src/domain/statement-view.ts`, `src/domain/breakdown.ts`; modify `src/domain/customer-copy.ts`. Tests alongside.

**Interfaces:**
- `buildStatementView(entries: LedgerEntry[], events: { id; type; reason: string | null; effectiveOn }[]): StatementItem[]` where `StatementItem = { kind: "entry"; row: StatementRow } | { kind: "group"; eventId; eventType: "endorsement_corrected" | "endorsement_voided" | "policy_cancelled"; reason: string | null; effectiveOn; rows: StatementRow[]; netCents: Cents; balanceAfterCents: Cents }`. Uses `buildStatement` order; consecutive rows sharing a `groupId` collapse into one group.
- `amountDueBreakdown(snapshot): { lines: { label: string; cents: Cents; detail?: string }[]; totalCents: Cents }` — one line per coverage with its charge in force (or "removed" at 0), "Unearned premium returned" (sum of cancellation credits, if any), "Payments" (negative), "Refunds" (positive); `totalCents === computeBalance(entries).balanceCents`.
- `describeEventForCustomer(event: { type; before; after }, snapshotForPreview?)` → sentence for `endorsement_added` ("We added Cyber add-on to your policy from Nov 1, 2026. It costs $1,098.08 for the rest of the term."), `endorsement_voided` ("We removed Cyber add-on, which was added by mistake. Its $1,121.10 charge was reversed."), `policy_cancelled` ("Your policy was cancelled from Apr 1, 2027. $1,504.11 of unearned premium was credited back."), `endorsement_corrected` (delegates to `describeCorrectionForCustomer` using before/after/balance fields stored on the event).

- [ ] Tests: debrief entries (GL, cyber, correction) → items `[entry, entry, group(corrected, 2 rows, net +2302)]`; two corrections → two groups with their own reasons; cancellation group nets the credits; breakdown for debrief corrected: GL 180000, Cyber 112110, total 292110 = balance; with payments/credits; voided line shows 0; sentences exact.
- [ ] Run → FAIL; implement; run → PASS; commit `feat(domain): statement grouping, amount-due breakdown, customer sentences`.

### Task 2: Customer portal data (server)
**Files:** Create `src/server/services/portal.ts` + test; modify `src/server/services/endorsements.ts` so `endorsement_corrected` events also store `balanceBeforeCents`/`balanceAfterCents` (for the sentence).

**Interfaces:**
- `getCustomerPortal(db, viewer: SessionUser, customerId: string): Promise<CustomerPortal | null>` — `null` if customer missing, id malformed, or owner of another business. `CustomerPortal = { customer; policies: PolicyView[] }` (newest first, reusing `getPolicyView`).

- [ ] Tests: owner own → data; owner other → null; broker any → data; no policies → `policies: []`; malformed id → null.
- [ ] Run → FAIL; implement; run → PASS; commit `feat(server): customer portal data with owner scoping`.

### Task 3: Portal components + owner pages
**Files:** Create `src/components/portal/{coverage-overview,amount-due-card,statement,endorsement-feed,policy-switcher}.tsx`; modify `src/app/portal/{coverage,billing,endorsements}/page.tsx`.

- Coverage: per policy card — status, term, coverage list (name, limit, deductible, effective date, "Added by endorsement" / "Removed" tags), and a compact amount-due summary linking to Billing. Cancelled → banner "Cancelled from {date}".
- Billing: `AmountDueCard` (big amount or credit, breakdown list from `amountDueBreakdown`, "Pay now" disabled with "Online payment arrives soon" until M4, hidden in readOnly) + `Statement` (expandable rows via `<details>`: calculation text, formula, "From: {event title} on {date}", payment ref when present; groups in a tinted card with the reason and net).
- Endorsements: feed of endorsement events newest first with `describeEventForCustomer`, date, and a tag (Added / Corrected / Removed).
- Multiple policies: a simple selector (`?policy=`), default newest.
- [ ] Build pages; `npm run typecheck && npm test && npm run lint` clean; screenshot owner pages; commit `feat(portal): coverage, statement and endorsements for policyholders`.

### Task 4: View as customer
**Files:** Create `src/app/broker/customers/[id]/view/{layout,page}.tsx`, `.../view/{billing,endorsements}/page.tsx`; modify broker policy page (button "View as customer") and customers table (link).
- Layout: `requireUser("broker")`, `getCustomerPortal`, `notFound()` on null; banner "Viewing as {Business} — read-only · Exit" (Exit → back to the policy/customers); tabs Coverage · Billing · Endorsements; same components with `readOnly`.
- [ ] Walk the debrief policy as broker → View as customer → Billing shows the correction group (+$23.02 with reason and customer sentence); log in as the owner of that customer and confirm identical numbers. Checks clean. Commit `feat(broker): view as customer`.

### Task 5: Review and report
- [ ] Full checks + `next build`; push; fresh reviewer on the M3 range; one fix pass; report.
