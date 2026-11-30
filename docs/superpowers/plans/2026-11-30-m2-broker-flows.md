# Milestone 2 — Broker Flows Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A broker can add a customer (with their login), issue a policy, add an endorsement, fix its effective date, remove it, cancel the policy, and move the demo clock — each with a live preview before confirming, every change written to the ledger in one locked transaction.

**Architecture:** Three layers. (1) `src/domain/` (pure, from M1) plans entries and previews. (2) `src/server/services/*` — plain async functions `(db, actor, input, ctx) => Promise<Result<T>>` that check the role, validate input, lock the policy row, load a snapshot, call the domain, re-check the preview the broker saw, and write entries + event + line changes in one transaction. Tested against an in-memory Postgres (PGlite) with the real migrations. (3) `src/server/actions/*` — thin `"use server"` wrappers: `requireUser("broker")`, call the service with the real `db` and the as-of date, `revalidatePath`. Client dialogs run the same domain functions on a serialized snapshot for instant previews.

**Tech Stack:** as M1, plus `@electric-sql/pglite` (dev, tests only).

**Spec:** `docs/superpowers/specs/2026-11-30-policy-admin-design.md` (§5–§10). M1 plan and its ledger rulings: `docs/superpowers/plans/2026-11-30-m1-foundation.md`, `.superpowers/sdd/2026-11-30-m1-foundation/progress.md`.

## Global Constraints

- Everything in M1's Global Constraints still holds (cents, half-up, sign, ISO calendar dates, domain purity, Result codes).
- **Every server action and every data-access function checks the role:** actions call `requireUser("broker")`; services return `forbidden` unless `actor.role === "broker"`; owner-facing reads filter by `actor.customerId`.
- **Every write that touches the ledger** runs in one `db.transaction`, starts with `SELECT … FOR UPDATE` on the policy row, re-loads the snapshot inside the transaction, and re-plans. Nothing is planned from data read outside the transaction.
- **Confirm re-checks the preview:** inputs carry what the broker saw (`expected…` fields); if the re-plan differs → `stale_preview`, nothing written.
- **Idempotency:** every mutating input carries `idempotencyKey` (UUID made when the dialog opens). Same key → same stored result, no second write.
- **Prices come from `COVERAGES[code].annualPremiumCents`**, never from client input.
- **Dates from forms** use native `<input type="date">` (value is already `YYYY-MM-DD`) and are validated with `calendarDate` (Zod + `parseCalendarDate`) before reaching the domain.
- Ledger rows are never updated or deleted. `coverage_lines.effective_on/status` and `policies.status/cancelled_on` are the only mutable state, always changed in the same transaction as the ledger rows that justify them.
- `effective_on` of new entries/events = the as-of date (`getAsOfDate()`), passed into services as `ctx.asOf`.
- Copy is warm and plain; UI says "endorsement", "effective date", "unearned premium" with tooltips.

## Review Focus

1. **Two brokers (or two tabs) confirm a correction on the same endorsement** → the second gets `stale_preview`; one reversal only. Pinned in Task 6 (`stale preview is rejected`) plus the M1 DB index.
2. **Double-click / retried request** → one write. Pinned in Task 5 (`same idempotency key posts once`) and reused by every service.
3. **Owner calls a broker action or reads another customer's policy** → `forbidden` / `null`. Pinned in Tasks 2 and 4.
4. **Demo clock set earlier than existing ledger dates** → refused (`clock_before_ledger`), so statements can't scramble. Pinned in Task 9.
5. **Date typed outside the policy term or malformed** → inline message, no 500. Pinned in Task 1 (`calendarDate` schema) and the domain guards.

**Deliberately moved:** "View as customer" ships in **M3** with the owner screens it renders (it has nothing to show until they exist). Refunds through Stripe ship in **M4**; in M2, cancellation posts the credits and shows "Refund due $X".

---

### Task 1: Test database, snapshot loader, ledger writer, idempotency

**Files:**
- Create: `src/server/db-types.ts`, `src/server/test-db.ts`, `src/server/ledger/snapshot.ts`, `src/server/ledger/post.ts`, `src/server/idempotency.ts`, `src/lib/validation.ts`
- Modify: `src/db/schema.ts` (`ledger_entries.created_by` FK without `ON DELETE SET NULL`), `src/domain/reversal.ts` (throw instead of falling back to posting date), new migration
- Test: `src/server/ledger/ledger.test.ts`, `src/lib/validation.test.ts`, `src/domain/correction.test.ts` (one added case)

**Interfaces:**
- `type AppDb = PgDatabase<PgQueryResultHKT, typeof schema>`; `type Tx = Parameters<Parameters<AppDb["transaction"]>[0]>[0]`; `type DbOrTx = AppDb | Tx`.
- `createTestDb(): Promise<{ db: AppDb; broker: SessionUser }>` — PGlite in memory, runs `drizzle/` migrations, inserts the broker user + settings row.
- `loadPolicySnapshot(tx: DbOrTx, policyId: string, opts?: { forUpdate?: boolean }): Promise<PolicySnapshot | null>` — maps rows to domain types (`createdAt` ISO string, `seq` number); `forUpdate` locks the policy row.
- `postChange(tx: Tx, args: { policyId; actorId; asOf: CalendarDate; event: { type: PolicyEventType; reason?: string; before?: unknown; after?: unknown }; drafts: LedgerEntryDraft[] }): Promise<{ eventId: string; entryIds: string[] }>` — inserts the event, then entries in draft order with `policyEventId`, `effectiveOn = asOf`, `createdBy`.
- `type PolicyEventType = "policy_issued" | "endorsement_added" | "endorsement_corrected" | "endorsement_voided" | "policy_cancelled"`.
- `withIdempotency<T>(tx: Tx, key: string, action: string, run: () => Promise<Result<T>>): Promise<Result<T>>` — `insert … on conflict do nothing returning`; if the key exists, return its stored result; else run and store the result (only `ok` results are stored; failures release the key).
- `calendarDate` (Zod string schema refined by `parseCalendarDate`, message "Enter a valid date."), `idempotencyKey = z.uuid()`, `reason = z.string().trim().min(5, "Add a short reason (at least 5 characters).")`.

- [ ] **Step 1:** `npm i -D @electric-sql/pglite`. Write `ledger.test.ts`: create test db; insert a customer + policy + GL line; `postChange` a `premium_charge` then (second transaction) a reversal + charge; `loadPolicySnapshot` returns entries in `seq` order with `policyEventId` set, `effectiveOn` = asOf, and `computeBalance` matches. Second test: `withIdempotency` called twice with the same key runs `run` once and returns equal results. Third: a failed `run` (returns `err`) leaves the key reusable.
- [ ] **Step 2:** `validation.test.ts`: `calendarDate.safeParse("2026-02-30").success === false`, `"2026-11-01"` ok; `reason` rejects `"ok"`.
- [ ] **Step 3:** Add to `correction.test.ts`: a charge whose `explanation.inputs.effectiveOn` is missing makes `planEffectiveDateCorrection` throw (programmer error).
- [ ] **Step 4:** Run `npx vitest run src/server src/lib src/domain` → new tests FAIL.
- [ ] **Step 5:** Implement; change `created_by` FK; `npm run db:generate && npm run db:migrate`.
- [ ] **Step 6:** Run `npm test` → PASS; `npm run typecheck` → 0.
- [ ] **Step 7:** Commit `feat(server): test db, snapshot loader, ledger writer, idempotency`.

---

### Task 2: Customers (with their login)

**Files:**
- Create: `src/server/services/customers.ts`, `src/server/actions/customers.ts`, `src/app/broker/customers/add-customer-dialog.tsx`
- Modify: `src/app/broker/customers/page.tsx`
- Test: `src/server/services/customers.test.ts`

**Interfaces:**
- `createCustomer(db, actor, input: { businessName; contactName; email; idempotencyKey }): Promise<Result<{ customerId: string; login: { email: string; password: string } }>>` — creates customer + owner user (password = `generatePassword()`: 3 lowercase words from a small built-in list + 2 digits, e.g. `maple-river-stone-42`). Codes: `forbidden`, `email_taken`, `invalid_input`.
- `listCustomers(db, actor): Promise<{ id; businessName; contactName; email; policyCount; createdAt }[]>` (broker only; owner → `[]`).
- Action `createCustomerAction(input)` → same Result; `revalidatePath("/broker/customers")`.

- [ ] **Step 1: Tests:** creates customer and owner login whose password verifies with `verifyPassword`; email is lowercased; duplicate email → `email_taken`; owner actor → `forbidden`; same idempotency key twice → one customer, same password returned.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement service + action.
- [ ] **Step 4: UI.** Customers page: `PageTitle "Your Customers."`, white card table (Business · Contact · Email · Policies · "Issue policy" link to `/broker/policies/new?customerId=…`), empty state when none. "Add customer" pill opens a Dialog (react-hook-form + zod) → on success the dialog switches to a **"Share these login details"** panel (email + password, copy buttons, note "Shown once. In a real portal we'd email an invite.").
- [ ] **Step 5:** `npm test`, `npm run typecheck`, `npm run lint` → clean. Commit `feat(broker): add customers with their own login`.

---

### Task 3: Issue a policy

**Files:**
- Create: `src/server/services/policies.ts` (issue + list), `src/server/actions/policies.ts`, `src/app/broker/policies/new/page.tsx`, `src/app/broker/policies/new/issue-form.tsx`, `src/components/money.tsx`, `src/components/date-input.tsx`
- Modify: `src/app/broker/policies/page.tsx`, `src/components/shell/app-shell.tsx` usage in `broker/layout.tsx` (primary action "New policy" → `/broker/policies/new`)
- Test: `src/server/services/policies.test.ts`

**Interfaces:**
- `issuePolicy(db, actor, input: { customerId; startOn; endOn; addOns: CoverageCode[]; idempotencyKey }, ctx: { asOf }): Promise<Result<{ policyId: string; policyNumber: string; totalCents: Cents }>>` — GL always included; addOns must be add-on codes; lines priced from catalog; inserts policy (`policyNumber = "PL-" + startYear + "-" + 5 random digits`, retry on unique conflict), lines, `postChange` with `policy_issued` (after = coverages + term). Codes: `forbidden`, `customer_not_found`, domain term codes, `invalid_input`.
- `listPolicies(db, actor): Promise<{ id; policyNumber; businessName; startOn; endOn; status; balance: Balance }[]>` — broker: all; owner: own customer only.
- `<Money cents signed? className>` — tabular numbers; negative shows as credit style. `<DateInput>` — styled native date input.

- [ ] **Step 1: Tests:** issuing GL + cyber 2026-10-01→2027-10-01 posts `[premium_charge 180000, premium_charge 120000]`, event `policy_issued`, balance 300000; a client can't change the price (no price in input type); 6-month term 2026-10-01→2027-04-01 GL = 89753; end > 12 months → `term_too_long`; unknown customer → `customer_not_found`; owner actor → `forbidden`; `listPolicies` for an owner of another customer returns `[]`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement.
- [ ] **Step 4: UI.** `/broker/policies/new`: customer select (pre-filled from `?customerId`), start date (default as-of), end date (default start + 1 year, editable, hint "Up to 12 months"), coverage checklist (GL checked + disabled with "Required"; add-ons with price and one-line description, tooltip on limit/deductible). Right column: **live premium preview** from `planIssuance` — one line per coverage with its `explanation.text`, total, and "Due now" note. Submit → redirect to `/broker/policies/[id]`, toast "Policy PL-… issued."
- [ ] **Step 5:** Policies list: table (Policy · Customer · Term · Status badge · Balance (due / credit / paid up)). Empty state with "Issue a policy" CTA.
- [ ] **Step 6:** `npm test`, typecheck, lint → clean. Commit `feat(broker): issue policies with a live premium preview`.

---

### Task 4: Policy page (read) and owner-scoped access

**Files:**
- Create: `src/server/services/policy-view.ts`, `src/app/broker/policies/[id]/page.tsx`, `src/components/policy/coverage-table.tsx`, `src/components/policy/ledger-table.tsx`, `src/components/policy/timeline.tsx`, `src/components/policy/status-badge.tsx`, `src/app/broker/page.tsx`, `src/app/portal/page.tsx`
- Test: `src/server/services/policy-view.test.ts`

**Interfaces:**
- `getPolicyView(db, viewer: SessionUser, policyId): Promise<PolicyView | null>` — `null` if not found or the viewer is an owner of another customer. `PolicyView = { snapshot: PolicySnapshot; policyNumber; customer: { id; businessName; contactName; email }; events: { id; type; effectiveOn; createdAt; reason; before; after; actorName }[]; balance: Balance; lineCurrent: Record<lineId, { effectiveOn; chargeCents }> }` (current values via `currentEffectiveOn` / `chargeInForce`).
- `src/app/broker/page.tsx` and `src/app/portal/page.tsx` redirect to `homeFor(user)`.

- [ ] **Step 1: Tests:** broker sees any policy; owner sees own; owner of a different customer gets `null`; `lineCurrent` reflects a correction (after Task 6 this is re-asserted there).
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement.
- [ ] **Step 4: UI.** Header: policy number, customer, status badge, term ("Oct 1, 2026 → Oct 1, 2027 · 365 days"). Three tiles: Premium in force · Paid · Amount due or Credit (from ledger). **Coverage** card: table (Coverage · Limit · Effective · Annual · Charge · Status) with a row-actions slot. **Ledger** card: simple table (Date · Description · Amount · Balance) using `buildStatement`, each row's `explanation.text` under the label; reversed rows struck through. **History** card: timeline of events newest first ("Cyber add-on effective date corrected Nov 1 → Oct 25 · Dana Levi · reason …"). Rich statement grouping is M3.
- [ ] **Step 5:** `npm test`, typecheck, lint → clean. Commit `feat(broker): policy page with coverage, ledger and history`.

---

### Task 5: Add an endorsement

**Files:**
- Create: `src/server/services/endorsements.ts` (add/correct/void live here), `src/server/actions/endorsements.ts`, `src/app/broker/policies/[id]/add-endorsement-dialog.tsx`
- Test: `src/server/services/endorsements.test.ts`

**Interfaces:**
- `addEndorsement(db, actor, input: { policyId; coverageCode; effectiveOn; expectedChargeCents; idempotencyKey }, ctx: { asOf }): Promise<Result<{ lineId: string; chargeCents: Cents }>>` — inserts the line (`source: "endorsement"`) and `endorsement_charge` via `postChange` (`endorsement_added`, after = code + date + charge). `stale_preview` if `expectedChargeCents` differs. Domain codes pass through.

- [ ] **Step 1: Tests:** cyber effective 2026-11-01 on the debrief policy → charge 109808, line active, balance += 109808; **same idempotency key posts once**; `coverage_already_active`; `outside_term`; wrong `expectedChargeCents` → `stale_preview` with nothing written; owner → `forbidden`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement.
- [ ] **Step 4: UI.** "Add coverage" pill on the policy page (hidden when cancelled or no add-ons left) → Dialog: coverage radio list (only inactive add-ons), effective date (default as-of, `min`/`max` = term), live preview "Cyber add-on, $1,200/yr × 334 of 365 days = $1,098.08" and "Amount due after this change: $X". Confirm → toast, dialog closes, page refreshes.
- [ ] **Step 5:** checks → clean. Commit `feat(broker): add endorsements mid-term`.

---

### Task 6: Fix an endorsement's effective date (the debrief flow)

**Files:**
- Modify: `src/server/services/endorsements.ts`, `src/server/actions/endorsements.ts`
- Create: `src/domain/customer-copy.ts`, `src/app/broker/policies/[id]/correct-date-dialog.tsx`
- Test: `src/server/services/endorsements.test.ts` (more cases), `src/domain/customer-copy.test.ts`

**Interfaces:**
- `correctEffectiveDate(db, actor, input: { policyId; coverageLineId; newEffectiveOn; reason; expectedChargeEntryId; expectedNewChargeCents; idempotencyKey }, ctx): Promise<Result<CorrectionPreview>>` — locks, re-plans, rejects `stale_preview` if the charge in force isn't `expectedChargeEntryId` or the new charge differs; posts `[correction_reversal, correction_charge]` with event `endorsement_corrected` (`before: { effectiveOn, chargeCents }`, `after: { effectiveOn, chargeCents, netCents }`, `reason`); updates `coverage_lines.effective_on`.
- `describeCorrectionForCustomer(p: CorrectionPreview, coverageName: string): string` →
  - net > 0: `"We corrected the start date of your Cyber add-on from Nov 1, 2026 to Oct 25, 2026. Because it started 7 days earlier, you owe $23.02 more."`
  - net < 0: `"… to Nov 8, 2026. Because it started 7 days later, you have a $23.01 credit."`
  - net = 0: `"We corrected the start date of your Cyber add-on from Nov 1, 2026 to Nov 2, 2026. Your balance doesn't change."` (format: `We corrected the start date of your {name} from {old} to {new}. Your balance doesn't change.`)
  - The day count is `|daysBetween(new, old)|`; "1 day" singular.

- [ ] **Step 1: Tests (service):** debrief policy (GL issued 2026-10-01, cyber endorsed 2026-11-01): correct to 2026-10-25 with reason → entries `-109808 / +112110`, line `effective_on` = 2026-10-25, event before/after/reason stored, balance + 2302; then correct again to 2026-11-08 using the new charge id → reversal of 112110, balance ends 2301 lower than original; **stale preview is rejected** (old `expectedChargeEntryId` after a correction → `stale_preview`, no rows); missing reason → `invalid_input`; base GL → `cannot_correct_base`; cancelled → `policy_cancelled`.
- [ ] **Step 2: Tests (copy):** the three sentences above, exactly.
- [ ] **Step 3:** Run → FAIL. **Step 4:** Implement.
- [ ] **Step 5: UI.** Coverage row action "Fix effective date" (add-ons only) → Dialog in three blocks: (1) new date input + required reason; (2) **live recalculation**: two columns *Before* / *After* (date, days, formula text, charge), then **Net change** in large type (+$23.02 due / $23.01 credit); (3) **"What the customer will see"** — a muted card with `describeCorrectionForCustomer`. Confirm disabled until valid. Stale-preview error message: "This policy changed while you were looking. We've refreshed the numbers — please check them again." and the dialog re-plans from the fresh snapshot.
- [ ] **Step 6:** checks → clean. Commit `feat(broker): correct an endorsement's effective date with live preview`.

---

### Task 7: Remove an endorsement added by mistake

**Files:**
- Modify: `src/server/services/endorsements.ts`, `src/server/actions/endorsements.ts`
- Create: `src/app/broker/policies/[id]/void-endorsement-dialog.tsx`
- Test: `src/server/services/endorsements.test.ts`

**Interfaces:**
- `voidEndorsement(db, actor, input: { policyId; coverageLineId; reason; expectedChargeEntryId; idempotencyKey }, ctx): Promise<Result<{ reversedChargeCents: Cents }>>` — posts `void_reversal`, event `endorsement_voided`, sets line `status = "voided"`.

- [ ] **Step 1: Tests:** void cyber → `-109808`, line voided, balance back to GL only; voiding again → `already_voided`; after void, the same coverage can be endorsed again (partial unique index allows it); base → `cannot_void_base`; stale → `stale_preview`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement.
- [ ] **Step 4: UI.** Row action "Remove (added by mistake)" → Dialog with explanation ("This removes the coverage from the day it started and reverses its full charge."), required reason, preview of reversal and resulting balance/credit, destructive-style confirm.
- [ ] **Step 5:** checks → clean. Commit `feat(broker): remove an endorsement added by mistake`.

---

### Task 8: Cancel a policy

**Files:**
- Create: `src/server/services/cancellation.ts`, `src/server/actions/cancellation.ts`, `src/app/broker/policies/[id]/cancel-policy-dialog.tsx`
- Test: `src/server/services/cancellation.test.ts`

**Interfaces:**
- `cancelPolicy(db, actor, input: { policyId; cancelOn; reason; expectedTotalCreditCents; idempotencyKey }, ctx): Promise<Result<CancellationPreview>>` — posts the credits with event `policy_cancelled`, sets `status = "cancelled"`, `cancelled_on`. Refund execution is M4.

- [ ] **Step 1: Tests:** cancel the corrected debrief policy on 2027-04-01 → credits `[-90247, -60164]`, status cancelled; then any endorse/correct/void → `policy_cancelled`; cancel again → `policy_cancelled`; stale total → `stale_preview`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement.
- [ ] **Step 4: UI.** "Cancel policy" (outline, destructive text) → Dialog: date (default as-of), reason, a short rule explainer with tooltip ("Pro-rata: you keep paying only for the days you were covered"), per-coverage table (Charge in force · Unearned days · Credit with formula), total credit, and outcome line: "Refund due: $X" or "Still owed (earned premium): $X". Note: "The refund is sent through Stripe in the next step of this build" (removed in M4).
- [ ] **Step 5:** checks → clean. Commit `feat(broker): pro-rata cancellation with preview`.

---

### Task 9: Demo clock

**Files:**
- Create: `src/server/services/settings.ts` (setAsOfDate), `src/server/actions/settings.ts`, `src/app/broker/settings/demo-clock-form.tsx`
- Modify: `src/app/broker/settings/page.tsx`
- Test: `src/server/services/settings.test.ts`

**Interfaces:**
- `setAsOfDate(db, actor, input: { asOfOn: CalendarDate | null }): Promise<Result<{ asOfOn: CalendarDate | null }>>` — `null` resets to today. Refuses a date (including "today" on reset) earlier than the newest `ledger_entries.effective_on` (`clock_before_ledger`, message names that date and points to Reset demo, which arrives in M6). Broker only.

- [ ] **Step 1: Tests:** set 2026-11-22 ok; with an entry effective 2026-11-22, setting 2026-11-01 → `clock_before_ledger`; reset → null; owner → `forbidden`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement.
- [ ] **Step 4: UI.** Settings → "Demo clock" card: current as-of date, date input, quick buttons "+1 week" / "+3 weeks", "Reset to today", explainer copy. Header chip updates after save.
- [ ] **Step 5:** checks → clean. Commit `feat(broker): demo clock settings`.

---

### Task 10: Walk the debrief scenario, deploy, report

- [ ] **Step 1:** Locally, as broker (clock only moves forward): add customer "Brightside Coffee Co." → issue GL policy 2026-10-01→2027-10-01 → add Cyber effective 2026-11-01 → set clock +3 weeks → fix date to 2026-10-25 with reason → ledger shows original struck through, reversal, new charge, balance +$23.02 vs before → fix again to 2026-11-08 → cancel 2027-04-01. Screenshot each dialog's preview to `.context/m2-*.png`.
- [ ] **Step 2:** `npm run typecheck && npm test && npm run lint && npx next build` → all exit 0.
- [ ] **Step 3:** Push; Vercel redeploys the PR branch. Smoke-test the same flow on the deployed URL (as-of resets afterwards).
- [ ] **Step 4:** Final whole-branch review (fresh reviewer), one fix pass, then stop and report to Josh: what works, screenshots, rulings, what M3 needs.
