# Milestone 1 — Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A deployed Next.js app with the full money engine (pure, tested), the database schema migrated on Neon, login for both roles, and the Corgi-style app shell — the base every later milestone builds on.

**Architecture:** All financial rules live in `src/domain/` as pure TypeScript functions that take a policy snapshot and return ledger-entry *drafts* plus a preview; they never touch the DB or framework. `src/db/` holds the Drizzle schema and a Neon WebSocket-pool client (transactions). `src/server/` holds auth and data access. Routes: `/login`, `/broker/*` (broker only), `/portal/*` (owner only).

**Tech Stack:** Next.js (App Router, latest) · TypeScript strict · Tailwind v4 + shadcn/ui · Drizzle ORM + drizzle-kit · `@neondatabase/serverless` (Pool) · Zod · react-hook-form · date-fns · Vitest · `jose` (signed session cookie) · `bcryptjs`.

**Spec:** `docs/superpowers/specs/2026-11-30-policy-admin-design.md` (read it; this plan argues from it). Brief: `BRIEF.md`.

Later milestones (M2 broker flows, M3 owner views, M4 Stripe, M5 Resend, M6 seed/reset/polish) get their own plans after M1 is reported.

## Global Constraints

- Money is integer cents (`number`, always an integer). No floats survive any domain function's output.
- Rounding: half-up, once per ledger entry, via `prorate()` (integer arithmetic only).
- Sign: positive = customer owes more; negative = customer owes less.
- Calendar dates are ISO strings `YYYY-MM-DD` everywhere in domain code and stored as Postgres `date`. Never construct a `Date` from a date string in local time.
- Term is `[startOn, endOn)`; `yearDays = daysBetween(startOn, addYears(startOn, 1))`; `charge = prorate(annualCents, endOn − effectiveOn, yearDays)`.
- `src/domain/` imports nothing from `next`, `react`, `drizzle-orm`, or `src/db`/`src/server`.
- tsconfig: `strict: true`, `noUncheckedIndexedAccess: true`.
- App name: **Policyline** (neutral). No Corgi name, logo, or illustrations.
- Theme tokens (exact): background `#f4f4f4`, card `#fff`, foreground `#313131`, primary/ring `#ff5c00`, primary-foreground `#fff`, muted/secondary `#f5f5f5`, muted-foreground `#777`, border/input/accent `#ececec`, sidebar `#f9f9f9`, sidebar-accent `#f2f2f2`, sidebar-border `#f5f5f5`, destructive `#ef4444`, radius `0.625rem`.
- Demo credentials (test values, published on the login page and README): broker `broker@policyline.test` / `demo-broker-2026`; owner `owner@mapleandrye.test` / `demo-owner-2026`.
- Error results from domain functions use `Result<T>` with a stable `code` string (listed per task); never throw for business-rule violations.

## Review Focus

1. **Date strings parsed in the machine's time zone** → off-by-one days. Expect identical results in any `TZ`. Pinned in Task 2 (tests run under `TZ=Pacific/Honolulu` and `TZ=Asia/Jerusalem`).
2. **Correcting or voiding a line whose charge in force is already a correction** → must reverse the latest charge, never the original twice. Pinned in Task 5 (repeated correction; void after correction).
3. **Acting on a voided line** (correct a voided endorsement) → `line_voided` error, no entries. Pinned in Task 5.
4. **Endorsing a coverage that's already active on the policy** → `coverage_already_active`. Pinned in Task 4.
5. **Owner hitting `/broker/*` or a logged-out user hitting any app route** → redirected to `/login` (or their own home), never a broker page. Pinned in Task 8 (`requireUser` unit test + manual curl check).

---

### Task 1: Scaffold the app

**Files:**
- Create: Next.js scaffold at repo root (`src/app/*`, `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `eslint.config.mjs`, `components.json`, `src/components/ui/*`, `src/lib/utils.ts`), `vitest.config.ts`, `src/domain/sanity.test.ts`
- Modify: `.gitignore` (merge), `CLAUDE.md`, `package.json` (keep Neon deps)

**Interfaces:**
- Produces: npm scripts `dev, build, start, lint, typecheck, test, db:generate, db:migrate, db:seed`; `@/*` → `src/*` alias.

- [ ] **Step 1: Scaffold in a temp dir and move in.** `create-next-app` refuses non-empty dirs, so run `npx create-next-app@latest scaffold-tmp --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm --yes`, then copy its contents to the repo root without overwriting `.git`, `.neon`, `.env.local`, `neon.ts`, `BRIEF.md`, `docs/`, `.context/`. Delete `scaffold-tmp`. Re-add Neon's deps: `npm i @neon/config @neon/env`.
- [ ] **Step 2: Merge `.gitignore`** so it contains Next's defaults plus `.neon`, `.env*` (but not `.env.example`: add `!.env.example`), `scaffold-tmp`.
- [ ] **Step 3: shadcn.** `npx shadcn@latest init` (defaults, neutral base), then `npx shadcn@latest add button card input label form select table tabs badge dialog sheet tooltip alert sonner skeleton separator dropdown-menu calendar popover sidebar breadcrumb avatar`.
- [ ] **Step 4: Deps.** `npm i drizzle-orm @neondatabase/serverless zod react-hook-form @hookform/resolvers date-fns jose bcryptjs` and `npm i -D drizzle-kit vitest tsx dotenv @types/bcryptjs`.
- [ ] **Step 5: tsconfig** — set `"strict": true, "noUncheckedIndexedAccess": true`.
- [ ] **Step 6: Vitest** — `vitest.config.ts` with `test.include: ["src/**/*.test.ts"]`, `environment: "node"`, and the `@` alias. Add `src/domain/sanity.test.ts`: `expect(1 + 1).toBe(2)`.
- [ ] **Step 7: Scripts** in `package.json`: `"typecheck": "tsc --noEmit"`, `"test": "vitest run"`, `"db:generate": "drizzle-kit generate"`, `"db:migrate": "drizzle-kit migrate"`, `"db:seed": "tsx src/db/seed.ts"`.
- [ ] **Step 8: Fix `CLAUDE.md`** — replace `@ASSIGNMENT.md` with `@BRIEF.md`.
- [ ] **Step 9: Verify.** Run `npm run typecheck && npm test && npm run build`. Expected: all exit 0, `1 passed`.
- [ ] **Step 10: Commit.** `git add -A && git commit -m "chore: scaffold Next.js, shadcn, Drizzle, Vitest"` (confirm `.env.local` is not staged).

---

### Task 2: Money and calendar-date primitives

**Files:**
- Create: `src/domain/money.ts`, `src/domain/dates.ts`, `src/domain/result.ts`
- Test: `src/domain/money.test.ts`, `src/domain/dates.test.ts`

**Interfaces:**
- Produces:
  - `type Cents = number`
  - `prorate(annualCents: Cents, days: number, yearDays: number): Cents` — half-up, integer math: `Math.floor((2 * annualCents * days + yearDays) / (2 * yearDays))` for non-negative inputs; throws on negative/non-integer inputs (programmer error).
  - `formatUSD(cents: Cents, opts?: { trimZeroCents?: boolean }): string` — `"$1,098.08"`, negatives `"-$1,098.08"`, `trimZeroCents` turns `"$1,200.00"` into `"$1,200"`.
  - `type CalendarDate = string` (`YYYY-MM-DD`)
  - `parseCalendarDate(s: string): CalendarDate` (validates, throws on invalid like `2026-02-30`)
  - `daysBetween(start: CalendarDate, end: CalendarDate): number` (end exclusive; may be negative)
  - `addDays(d: CalendarDate, n: number): CalendarDate`, `addYears(d: CalendarDate, n: number): CalendarDate` (Feb 29 + 1y → Feb 28)
  - `yearDaysFrom(start: CalendarDate): number`
  - `isWithin(d: CalendarDate, start: CalendarDate, end: CalendarDate): boolean` (`start ≤ d < end`)
  - `compareDates(a, b): -1 | 0 | 1`, `maxDate(a, b): CalendarDate`
  - `formatDate(d: CalendarDate): string` → `"Nov 1, 2026"`
  - `type Result<T> = { ok: true; value: T } | { ok: false; error: { code: string; message: string } }`, helpers `ok(value)`, `err(code, message)`.
- All date math via UTC (`Date.UTC`) — no local-time parsing.

- [ ] **Step 1: Write failing tests** (`money.test.ts`):

```ts
import { prorate, formatUSD } from "./money";
test("prorate: debrief values", () => {
  expect(prorate(120000, 334, 365)).toBe(109808);
  expect(prorate(120000, 341, 365)).toBe(112110);
  expect(prorate(120000, 327, 365)).toBe(107507);
});
test("prorate: half-up", () => {
  expect(prorate(1, 1, 2)).toBe(1);
  expect(prorate(3, 1, 2)).toBe(2);
  expect(prorate(180000, 1, 365)).toBe(493);
});
test("prorate: full term equals annual, incl. leap year", () => {
  expect(prorate(180000, 365, 365)).toBe(180000);
  expect(prorate(180000, 366, 366)).toBe(180000);
});
test("prorate: large values stay exact", () => {
  expect(prorate(99_999_999, 366, 366)).toBe(99_999_999);
});
test("prorate: zero days", () => expect(prorate(120000, 0, 365)).toBe(0));
test("formatUSD", () => {
  expect(formatUSD(109808)).toBe("$1,098.08");
  expect(formatUSD(-2301)).toBe("-$23.01");
  expect(formatUSD(120000, { trimZeroCents: true })).toBe("$1,200");
  expect(formatUSD(0)).toBe("$0.00");
});
```

(`dates.test.ts`):

```ts
import { daysBetween, addYears, yearDaysFrom, isWithin, addDays, formatDate, parseCalendarDate } from "./dates";
test("daysBetween", () => {
  expect(daysBetween("2026-11-01", "2027-10-01")).toBe(334);
  expect(daysBetween("2026-10-25", "2027-10-01")).toBe(341);
  expect(daysBetween("2027-04-01", "2027-10-01")).toBe(183);
  expect(daysBetween("2026-10-01", "2026-10-02")).toBe(1);
});
test("yearDaysFrom handles leap years", () => {
  expect(yearDaysFrom("2026-10-01")).toBe(365);
  expect(yearDaysFrom("2027-10-01")).toBe(366);
  expect(addYears("2028-02-29", 1)).toBe("2029-02-28");
});
test("isWithin is end-exclusive", () => {
  expect(isWithin("2026-10-01", "2026-10-01", "2027-10-01")).toBe(true);
  expect(isWithin("2027-10-01", "2026-10-01", "2027-10-01")).toBe(false);
});
test("addDays / formatDate / parse", () => {
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  expect(formatDate("2026-11-01")).toBe("Nov 1, 2026");
  expect(() => parseCalendarDate("2026-02-30")).toThrow();
});
```

- [ ] **Step 2: Run** `npx vitest run src/domain/money.test.ts src/domain/dates.test.ts` — expect FAIL (modules missing).
- [ ] **Step 3: Implement** `money.ts`, `dates.ts`, `result.ts` per the interfaces.
- [ ] **Step 4: Run** the same command — PASS. Then run it twice more with `TZ=Pacific/Honolulu` and `TZ=Asia/Jerusalem` prefixed — PASS both.
- [ ] **Step 5: Commit** `feat(domain): money and calendar-date primitives`.

---

### Task 3: Catalog, charge calculation, explanations

**Files:**
- Create: `src/domain/catalog.ts`, `src/domain/charge.ts`, `src/domain/types.ts`
- Test: `src/domain/charge.test.ts`

**Interfaces:**
- Consumes: Task 2.
- Produces (`types.ts`):

```ts
export type CoverageCode = "gl" | "hnoa" | "cyber" | "increased_limits";
export type LedgerEntryType =
  | "premium_charge" | "endorsement_charge" | "correction_reversal" | "correction_charge"
  | "void_reversal" | "cancellation_credit" | "payment" | "refund";
export interface Explanation {
  label: string;            // short row label, e.g. "Cyber add-on — endorsement"
  text: string;             // plain-English calculation
  formula: string;          // e.g. "round(annual × coveredDays / yearDays)"
  inputs: Record<string, string | number>;
}
export interface CoverageLine {
  id: string; coverageCode: CoverageCode; annualPremiumCents: Cents;
  effectiveOn: CalendarDate; status: "active" | "voided"; source: "issuance" | "endorsement";
}
export interface LedgerEntry {
  id: string; type: LedgerEntryType; amountCents: Cents;
  coverageLineId: string | null; reversesEntryId: string | null;
  paymentId: string | null; policyEventId: string | null;
  effectiveOn: CalendarDate; createdAt: string; explanation: Explanation;
}
export type LedgerEntryDraft = Omit<LedgerEntry, "id" | "paymentId" | "policyEventId" | "effectiveOn" | "createdAt">;
export interface PolicySnapshot {
  id: string; startOn: CalendarDate; endOn: CalendarDate;
  status: "active" | "cancelled"; cancelledOn: CalendarDate | null;
  lines: CoverageLine[]; entries: LedgerEntry[];
}
```

- `catalog.ts`: `COVERAGES: Record<CoverageCode, { code; name; kind: "base" | "addon"; annualPremiumCents; limitText; deductibleCents: Cents | null; description }>` with exact spec §5.2 values: gl "General Liability" base 180000 "$1M per occurrence / $2M aggregate" 100000; hnoa "Hired & Non-Owned Auto" 42000 "$1M" 0; cyber "Cyber add-on" 120000 "$250K / $250K" 250000; increased_limits "Increased Limits" 60000 "Raises GL to $2M / $4M" null.
- `charge.ts`: `computeLineCharge(args: { coverageCode: CoverageCode; annualPremiumCents: Cents; effectiveOn: CalendarDate; policyStartOn: CalendarDate; policyEndOn: CalendarDate }): { amountCents: Cents; coveredDays: number; yearDays: number; explanation: Omit<Explanation, "label"> }`.
  - `text` exact format: `` `${name}, ${formatUSD(annual,{trimZeroCents:true})}/yr × ${coveredDays} of ${yearDays} days = ${formatUSD(amount)}` ``.

- [ ] **Step 1: Failing test:**

```ts
test("cyber endorsement charge matches the debrief example", () => {
  const c = computeLineCharge({ coverageCode: "cyber", annualPremiumCents: 120000,
    effectiveOn: "2026-11-01", policyStartOn: "2026-10-01", policyEndOn: "2027-10-01" });
  expect(c.amountCents).toBe(109808);
  expect(c.coveredDays).toBe(334);
  expect(c.yearDays).toBe(365);
  expect(c.explanation.text).toBe("Cyber add-on, $1,200/yr × 334 of 365 days = $1,098.08");
  expect(c.explanation.inputs).toMatchObject({ annualPremiumCents: 120000, coveredDays: 334, yearDays: 365, effectiveOn: "2026-11-01", policyEndOn: "2027-10-01" });
});
test("6-month term charges about half", () => {
  expect(computeLineCharge({ coverageCode: "gl", annualPremiumCents: 180000, effectiveOn: "2026-10-01",
    policyStartOn: "2026-10-01", policyEndOn: "2027-04-01" }).amountCents).toBe(89753);
});
test("leap-year full term charges exactly the annual premium", () => {
  expect(computeLineCharge({ coverageCode: "gl", annualPremiumCents: 180000, effectiveOn: "2027-10-01",
    policyStartOn: "2027-10-01", policyEndOn: "2028-10-01" }).amountCents).toBe(180000);
});
test("1-day policy", () => {
  expect(computeLineCharge({ coverageCode: "gl", annualPremiumCents: 180000, effectiveOn: "2026-10-01",
    policyStartOn: "2026-10-01", policyEndOn: "2026-10-02" }).amountCents).toBe(493);
});
```

- [ ] **Step 2: Run** `npx vitest run src/domain/charge.test.ts` — FAIL.
- [ ] **Step 3: Implement** `types.ts`, `catalog.ts`, `charge.ts`.
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat(domain): coverage catalog and explained line charges`.

---

### Task 4: Charge in force, issuance, endorsement

**Files:**
- Create: `src/domain/charge-in-force.ts`, `src/domain/issuance.ts`, `src/domain/endorsement.ts`, `src/domain/test-helpers.ts` (snapshot builder for tests only)
- Test: `src/domain/issuance.test.ts`, `src/domain/endorsement.test.ts`

**Interfaces:**
- Consumes: Tasks 2–3.
- Produces:
  - `chargeInForce(policy: PolicySnapshot, coverageLineId: string): LedgerEntry | null` — latest entry for the line with type in {`premium_charge`, `endorsement_charge`, `correction_charge`} that no other entry reverses (`reversesEntryId`).
  - `validateTerm(startOn: CalendarDate, endOn: CalendarDate): Result<{ termDays: number; yearDays: number }>` — codes: `end_before_start` (end ≤ start), `term_too_long` (end > addYears(start,1)).
  - `planIssuance(input: { startOn; endOn; lines: { coverageLineId: string; coverageCode: CoverageCode; annualPremiumCents: Cents }[] }): Result<{ entries: LedgerEntryDraft[]; totalCents: Cents }>` — one `premium_charge` per line effective at `startOn`; codes: term codes above, `missing_base` (no `gl`), `duplicate_coverage`.
  - `planEndorsement(policy: PolicySnapshot, input: { coverageLineId: string; coverageCode: CoverageCode; annualPremiumCents: Cents; effectiveOn: CalendarDate }): Result<{ entries: LedgerEntryDraft[]; amountCents: Cents }>` — one `endorsement_charge`; codes: `policy_cancelled`, `outside_term` (not `startOn ≤ e < endOn`), `coverage_already_active` (an active line with the same code exists), `cannot_endorse_base` (code `gl`).
  - **A line's current effective date** is always `chargeInForce(policy, lineId).explanation.inputs.effectiveOn` (falls back to `line.effectiveOn`). Corrections and cancellation both use this, so domain code never depends on the caller having updated `coverage_lines.effective_on`.
  - `test-helpers.ts`:
    - `debriefPolicy(opts?: { paid?: boolean }): PolicySnapshot` — policy `pol_1` 2026-10-01→2027-10-01. Line `ln_gl` (gl, issuance, 2026-10-01) with `premium_charge` `e_gl` +180000 (effectiveOn 2026-10-01). Line `ln_cy` (cyber, endorsement, 2026-11-01) with `endorsement_charge` `e_cy` +109808 (effectiveOn 2026-11-01). Both built with `computeLineCharge` so `explanation.inputs.effectiveOn` is set. When `paid` (default true): `payment` entries `e_pay1` −180000 (`pay_1`, 2026-10-01) and `e_pay2` −109808 (`pay_2`, 2026-11-01). `createdAt` strictly increasing in that order.
    - `applyDrafts(policy, drafts, effectiveOn, opts?: { policyEventId?: string }): PolicySnapshot` — assigns ids `d_1`, `d_2`, … (counter per call chain), `createdAt` later than all existing, appends.
    - `addPayment(policy, amountCents, paymentId, effectiveOn): PolicySnapshot` — appends a `payment` entry of `-amountCents`.
    - `voidLine(policy, lineId): PolicySnapshot` — returns a copy with that line's status `voided`.

- [ ] **Step 1: Failing tests:**

```ts
// issuance.test.ts
test("issues GL + cyber as premium charges", () => {
  const r = planIssuance({ startOn: "2026-10-01", endOn: "2027-10-01", lines: [
    { coverageLineId: "ln_gl", coverageCode: "gl", annualPremiumCents: 180000 },
    { coverageLineId: "ln_cy", coverageCode: "cyber", annualPremiumCents: 120000 } ] });
  expect(r.ok && r.value.entries.map(e => [e.type, e.amountCents])).toEqual([["premium_charge", 180000], ["premium_charge", 120000]]);
  expect(r.ok && r.value.totalCents).toBe(300000);
});
test("term validation", () => {
  expect(validateTerm("2026-10-01", "2026-10-01")).toMatchObject({ ok: false, error: { code: "end_before_start" } });
  expect(validateTerm("2026-10-01", "2027-10-02")).toMatchObject({ ok: false, error: { code: "term_too_long" } });
  expect(validateTerm("2026-10-01", "2026-10-02")).toMatchObject({ ok: true });
});
test("issuance requires base GL", () => {
  expect(planIssuance({ startOn: "2026-10-01", endOn: "2027-10-01",
    lines: [{ coverageLineId: "x", coverageCode: "cyber", annualPremiumCents: 120000 }] }))
    .toMatchObject({ ok: false, error: { code: "missing_base" } });
});

// endorsement.test.ts
test("endorsement charges from effective date to end", () => {
  const p = debriefPolicy();
  const r = planEndorsement(p, { coverageLineId: "ln_h", coverageCode: "hnoa", annualPremiumCents: 42000, effectiveOn: "2026-11-01" });
  expect(r.ok && r.value.amountCents).toBe(38433); // 42000 × 334 / 365 = 38432.88
});
test("endorsement guards", () => {
  const p = debriefPolicy();
  const base = { coverageLineId: "n", annualPremiumCents: 42000 };
  expect(planEndorsement(p, { ...base, coverageCode: "hnoa", effectiveOn: "2027-10-01" })).toMatchObject({ ok: false, error: { code: "outside_term" } });
  expect(planEndorsement(p, { ...base, coverageCode: "cyber", effectiveOn: "2026-12-01" })).toMatchObject({ ok: false, error: { code: "coverage_already_active" } });
  expect(planEndorsement({ ...p, status: "cancelled", cancelledOn: "2026-12-01" }, { ...base, coverageCode: "hnoa", effectiveOn: "2026-11-15" })).toMatchObject({ ok: false, error: { code: "policy_cancelled" } });
});
test("chargeInForce returns the unreversed charge", () => {
  expect(chargeInForce(debriefPolicy(), "ln_cy")?.id).toBe("e_cy");
});
```

- [ ] **Step 2: Run** `npx vitest run src/domain/issuance.test.ts src/domain/endorsement.test.ts` — FAIL.
- [ ] **Step 3: Implement.** Explanation labels: `"<Coverage name> — premium"` / `"<Coverage name> — endorsement"`.
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat(domain): issuance, endorsement, charge in force`.

---

### Task 5: Corrections and voids (the debrief scenario)

**Files:**
- Create: `src/domain/correction.ts`, `src/domain/void.ts`, `src/domain/balance.ts`
- Test: `src/domain/correction.test.ts`, `src/domain/void.test.ts`

**Interfaces:**
- Consumes: Tasks 2–4.
- Produces:
  - `computeBalance(entries: LedgerEntry[]): { balanceCents: Cents; amountDueCents: Cents; creditCents: Cents }`.
  - `planEffectiveDateCorrection(policy: PolicySnapshot, input: { coverageLineId: string; newEffectiveOn: CalendarDate }): Result<{ entries: [LedgerEntryDraft, LedgerEntryDraft]; preview: { oldEffectiveOn; newEffectiveOn; oldChargeCents; newChargeCents; netCents; balanceBeforeCents; balanceAfterCents } }>` — entries are `[correction_reversal (−old, reversesEntryId = chargeInForce.id), correction_charge (+new)]`. Codes: `policy_cancelled`, `line_not_found`, `line_voided`, `outside_term`, `same_date`.
  - The line's current effective date = `chargeInForce(...).explanation.inputs.effectiveOn`; callers update `coverage_lines.effective_on` after posting.
  - `planVoid(policy, input: { coverageLineId: string }): Result<{ entries: [LedgerEntryDraft]; preview: { reversedChargeCents; balanceBeforeCents; balanceAfterCents } }>` — `void_reversal` of the charge in force. Codes: `policy_cancelled`, `line_not_found`, `cannot_void_base` (gl), `already_voided`.
  - Reversal explanation text: `` `Reverses ${name} charge of ${formatUSD(old)} (effective ${formatDate(oldDate)})` ``.

- [ ] **Step 1: Failing tests** (`correction.test.ts`):

```ts
test("debrief: one week earlier after payment → $23.02 due", () => {
  const p = debriefPolicy();
  const r = planEffectiveDateCorrection(p, { coverageLineId: "ln_cy", newEffectiveOn: "2026-10-25" });
  if (!r.ok) throw new Error(r.error.code);
  const [rev, chg] = r.value.entries;
  expect(rev).toMatchObject({ type: "correction_reversal", amountCents: -109808, reversesEntryId: "e_cy" });
  expect(chg).toMatchObject({ type: "correction_charge", amountCents: 112110 });
  expect(r.value.preview).toMatchObject({ oldChargeCents: 109808, newChargeCents: 112110, netCents: 2302, balanceBeforeCents: 0, balanceAfterCents: 2302 });
  expect(chg.explanation.text).toBe("Cyber add-on, $1,200/yr × 341 of 365 days = $1,121.10");
});
test("one week later → $23.01 credit", () => {
  const r = planEffectiveDateCorrection(debriefPolicy(), { coverageLineId: "ln_cy", newEffectiveOn: "2026-11-08" });
  expect(r.ok && r.value.preview).toMatchObject({ newChargeCents: 107507, netCents: -2301, balanceAfterCents: -2301 });
});
test("repeated correction reverses the latest charge, not the original", () => {
  const p0 = debriefPolicy();
  const r1 = planEffectiveDateCorrection(p0, { coverageLineId: "ln_cy", newEffectiveOn: "2026-10-25" });
  if (!r1.ok) throw new Error();
  const p1 = applyDrafts(p0, r1.value.entries, "2026-11-22");
  const r2 = planEffectiveDateCorrection(p1, { coverageLineId: "ln_cy", newEffectiveOn: "2026-11-08" });
  if (!r2.ok) throw new Error();
  const correctionCharge = p1.entries.find(e => e.type === "correction_charge")!;
  expect(r2.value.entries[0]).toMatchObject({ amountCents: -112110, reversesEntryId: correctionCharge.id });
  expect(r2.value.preview.balanceAfterCents).toBe(-2301);
});
test("guards", () => {
  const p = debriefPolicy();
  expect(planEffectiveDateCorrection(p, { coverageLineId: "ln_cy", newEffectiveOn: "2026-11-01" })).toMatchObject({ ok: false, error: { code: "same_date" } });
  expect(planEffectiveDateCorrection(p, { coverageLineId: "ln_cy", newEffectiveOn: "2026-09-30" })).toMatchObject({ ok: false, error: { code: "outside_term" } });
  expect(planEffectiveDateCorrection({ ...p, status: "cancelled", cancelledOn: "2027-01-01" }, { coverageLineId: "ln_cy", newEffectiveOn: "2026-10-25" })).toMatchObject({ ok: false, error: { code: "policy_cancelled" } });
  expect(planEffectiveDateCorrection(voidLine(p, "ln_cy"), { coverageLineId: "ln_cy", newEffectiveOn: "2026-10-25" })).toMatchObject({ ok: false, error: { code: "line_voided" } });
});
test("correction before payment just changes the amount due", () => {
  const r = planEffectiveDateCorrection(debriefPolicy({ paid: false }), { coverageLineId: "ln_cy", newEffectiveOn: "2026-10-25" });
  expect(r.ok && r.value.preview.balanceAfterCents).toBe(180000 + 112110);
});
```

(`void.test.ts`):

```ts
test("void after payment becomes a credit", () => {
  const r = planVoid(debriefPolicy(), { coverageLineId: "ln_cy" });
  expect(r.ok && r.value.entries[0]).toMatchObject({ type: "void_reversal", amountCents: -109808, reversesEntryId: "e_cy" });
  expect(r.ok && r.value.preview.balanceAfterCents).toBe(-109808);
});
test("void after a correction reverses the correction charge", () => {
  const p0 = debriefPolicy();
  const r1 = planEffectiveDateCorrection(p0, { coverageLineId: "ln_cy", newEffectiveOn: "2026-10-25" });
  if (!r1.ok) throw new Error();
  const p1 = applyDrafts(p0, r1.value.entries, "2026-11-22");
  const r = planVoid(p1, { coverageLineId: "ln_cy" });
  expect(r.ok && r.value.entries[0].amountCents).toBe(-112110);
});
test("void guards", () => {
  expect(planVoid(debriefPolicy(), { coverageLineId: "ln_gl" })).toMatchObject({ ok: false, error: { code: "cannot_void_base" } });
  expect(planVoid(voidLine(debriefPolicy(), "ln_cy"), { coverageLineId: "ln_cy" })).toMatchObject({ ok: false, error: { code: "already_voided" } });
});
```

- [ ] **Step 2: Run** `npx vitest run src/domain/correction.test.ts src/domain/void.test.ts` — FAIL.
- [ ] **Step 3: Implement** `balance.ts`, `correction.ts`, `void.ts`.
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat(domain): effective-date corrections and voids via reversals`.

---

### Task 6: Cancellation, refund allocation, statement

**Files:**
- Create: `src/domain/cancellation.ts`, `src/domain/refunds.ts`, `src/domain/statement.ts`
- Test: `src/domain/cancellation.test.ts`, `src/domain/refunds.test.ts`, `src/domain/statement.test.ts`

**Interfaces:**
- Consumes: Tasks 2–5.
- Produces:
  - `planCancellation(policy, input: { cancelOn: CalendarDate }): Result<{ entries: LedgerEntryDraft[]; preview: { lines: { coverageLineId; coverageCode; chargeInForceCents; unearnedDays; creditCents }[]; totalCreditCents; balanceBeforeCents; balanceAfterCents; refundDueCents; amountDueCents } }>` — one `cancellation_credit` (negative) per active line with a charge in force; `unearnedDays = daysBetween(maxDate(cancelOn, lineEffectiveOn), endOn)`; `creditCents = prorate(annual, unearnedDays, yearDays)`; voided lines skipped. Codes: `policy_cancelled`, `outside_term`. Explanation text: `` `Unearned ${name}: ${formatUSD(annual,{trimZeroCents:true})}/yr × ${unearnedDays} of ${yearDays} days = ${formatUSD(credit)}` ``.
  - `allocateRefund(amountCents: Cents, payments: { paymentId: string; amountCents: Cents; refundedCents: Cents; succeededAt: string }[]): Result<{ paymentId: string; amountCents: Cents }[]>` — newest `succeededAt` first, capped at `amountCents − refundedCents`. Codes: `nothing_to_refund` (≤0), `exceeds_refundable`.
  - `buildStatement(entries: LedgerEntry[]): StatementRow[]` where `StatementRow = { entry: LedgerEntry; runningBalanceCents: Cents; isReversed: boolean; reversedByEntryId: string | null; groupId: string | null }` — sorted by `effectiveOn` then `createdAt`; `groupId = policyEventId` for `correction_reversal | correction_charge | void_reversal | cancellation_credit`, else null.

- [ ] **Step 1: Failing tests:**

```ts
// cancellation.test.ts
test("cancel after endorsement + correction, fully paid → pro-rata refund", () => {
  const p0 = debriefPolicy();
  const r1 = planEffectiveDateCorrection(p0, { coverageLineId: "ln_cy", newEffectiveOn: "2026-10-25" });
  if (!r1.ok) throw new Error();
  const p = addPayment(applyDrafts(p0, r1.value.entries, "2026-11-22"), 2302, "pay_3", "2026-11-23");
  const r = planCancellation(p, { cancelOn: "2027-04-01" });
  if (!r.ok) throw new Error(r.error.code);
  expect(r.value.preview.lines.map(l => [l.coverageCode, l.unearnedDays, l.creditCents])).toEqual([["gl", 183, 90247], ["cyber", 183, 60164]]);
  expect(r.value.preview).toMatchObject({ totalCreditCents: 150411, balanceBeforeCents: 0, balanceAfterCents: -150411, refundDueCents: 150411, amountDueCents: 0 });
});
test("cancel before the endorsement starts credits its full charge", () => {
  const r = planCancellation(debriefPolicy(), { cancelOn: "2026-10-15" });
  expect(r.ok && r.value.preview.lines.map(l => l.creditCents)).toEqual([173096, 109808]);
});
test("cancel with unpaid premium leaves earned premium due", () => {
  const p = debriefPolicy({ paid: false });
  const noCyber = { ...p, lines: p.lines.filter(l => l.id === "ln_gl"), entries: p.entries.filter(e => e.coverageLineId === "ln_gl") };
  const r = planCancellation(noCyber, { cancelOn: "2027-04-01" });
  expect(r.ok && r.value.preview).toMatchObject({ balanceAfterCents: 89753, amountDueCents: 89753, refundDueCents: 0 });
});
test("cancellation guards and voided lines", () => {
  const p = debriefPolicy();
  expect(planCancellation(p, { cancelOn: "2027-10-01" })).toMatchObject({ ok: false, error: { code: "outside_term" } });
  expect(planCancellation({ ...p, status: "cancelled", cancelledOn: "2027-01-01" }, { cancelOn: "2027-02-01" })).toMatchObject({ ok: false, error: { code: "policy_cancelled" } });
  const r = planCancellation(voidLine(p, "ln_cy"), { cancelOn: "2027-04-01" });
  expect(r.ok && r.value.preview.lines.map(l => l.coverageCode)).toEqual(["gl"]);
});

// refunds.test.ts
const pays = [
  { paymentId: "pay_1", amountCents: 180000, refundedCents: 0, succeededAt: "2026-10-01T10:00:00Z" },
  { paymentId: "pay_2", amountCents: 109808, refundedCents: 0, succeededAt: "2026-11-01T10:00:00Z" } ];
test("newest first, capped per payment", () => {
  expect(allocateRefund(150411, pays)).toEqual({ ok: true, value: [{ paymentId: "pay_2", amountCents: 109808 }, { paymentId: "pay_1", amountCents: 40603 }] });
});
test("respects prior refunds", () => {
  const r = allocateRefund(20000, [pays[0]!, { ...pays[1]!, refundedCents: 100000 }]);
  expect(r).toEqual({ ok: true, value: [{ paymentId: "pay_2", amountCents: 9808 }, { paymentId: "pay_1", amountCents: 10192 }] });
});
test("refund guards", () => {
  expect(allocateRefund(0, pays)).toMatchObject({ ok: false, error: { code: "nothing_to_refund" } });
  expect(allocateRefund(289809, pays)).toMatchObject({ ok: false, error: { code: "exceeds_refundable" } });
});

// statement.test.ts
test("running balance, reversed flag, correction grouping", () => {
  const p0 = debriefPolicy();
  const r1 = planEffectiveDateCorrection(p0, { coverageLineId: "ln_cy", newEffectiveOn: "2026-10-25" });
  if (!r1.ok) throw new Error();
  const p1 = applyDrafts(p0, r1.value.entries, "2026-11-22", { policyEventId: "ev_corr" });
  const rows = buildStatement(p1.entries);
  expect(rows.map(r => r.runningBalanceCents)).toEqual([180000, 0, 109808, 0, -109808, 2302]);
  expect(rows.find(r => r.entry.id === "e_cy")!).toMatchObject({ isReversed: true });
  expect(rows.filter(r => r.groupId === "ev_corr")).toHaveLength(2);
});
```

- [ ] **Step 2: Run** `npx vitest run src/domain` — new tests FAIL.
- [ ] **Step 3: Implement** the three modules.
- [ ] **Step 4: Run** `npx vitest run src/domain` — all PASS; also with `TZ=Pacific/Honolulu`.
- [ ] **Step 5: Commit** `feat(domain): pro-rata cancellation, refund allocation, statement`.

---

### Task 7: Database schema, client, env, migration

**Files:**
- Create: `src/env.ts`, `.env.example`, `src/db/schema.ts`, `src/db/index.ts`, `drizzle.config.ts`, `drizzle/*` (generated)
- Test: `src/env.test.ts`

**Interfaces:**
- Produces:
  - `env` (Zod-parsed): required `DATABASE_URL`, `SESSION_SECRET` (≥32 chars); optional for now `DATABASE_URL_UNPOOLED, STRIPE_SECRET_KEY, NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY, STRIPE_WEBHOOK_SECRET, RESEND_API_KEY, EMAIL_TO_OVERRIDE`. Export `parseEnv(raw: Record<string, string | undefined>)` for tests.
  - `db` — `drizzle(new Pool({ connectionString: env.DATABASE_URL }), { schema })` from `drizzle-orm/neon-serverless`. If `globalThis.WebSocket` is undefined, set `neonConfig.webSocketConstructor` from `ws` (`npm i ws`).
  - Tables (uuid PKs `defaultRandom()`, `created_at timestamptz default now()`, money `integer`, dates `date` with `mode: "string"`): `users(email unique, password_hash, name, role enum broker|owner, customer_id nullable)`, `customers(business_name, contact_name, email)`, `policies(customer_id, policy_number unique, start_on, end_on, status enum active|cancelled, cancelled_on nullable)`, `coverage_lines(policy_id, coverage_code enum, annual_premium_cents, effective_on, status enum active|voided, source enum issuance|endorsement)`, `ledger_entries(policy_id, type enum §5.4, amount_cents, coverage_line_id, reverses_entry_id self-ref, policy_event_id, payment_id, effective_on, created_by, explanation jsonb)`, `payments(policy_id, direction enum in|out, amount_cents, status enum pending|processing|succeeded|failed, stripe_payment_intent_id, stripe_refund_id, refunds_payment_id nullable, failure_reason, succeeded_at)`, `policy_events(policy_id, type text, actor_user_id, effective_on, reason, before jsonb, after jsonb)`, `integration_events(provider enum stripe|resend, event_id unique, type, payload jsonb, received_at, processed_at, policy_id nullable, payment_id nullable)`, `idempotency_keys(key PK text, action text, result jsonb, created_at)`, `settings(id int PK = 1, as_of_on date nullable)`. Coverage catalog stays in code (`src/domain/catalog.ts`); `coverage_code` enum mirrors it.
  - `drizzle.config.ts` uses `DATABASE_URL_UNPOOLED` (fallback `DATABASE_URL`), loads `.env.local` via `dotenv`.

- [ ] **Step 1: Failing test** `src/env.test.ts`: `parseEnv({ DATABASE_URL: "postgres://x", SESSION_SECRET: "a".repeat(32) })` succeeds; missing `SESSION_SECRET` throws with a message naming it.
- [ ] **Step 2: Run** `npx vitest run src/env.test.ts` — FAIL. Implement `src/env.ts`. Run — PASS.
- [ ] **Step 3: Add `SESSION_SECRET`** to `.env.local` (`openssl rand -base64 48`). Write `.env.example` with every key from the spec, blank values, and a comment per key.
- [ ] **Step 4: Write schema, client, drizzle config.** Run `npm run db:generate` → a migration in `drizzle/`. Run `npm run db:migrate` → exit 0.
- [ ] **Step 5: Verify** `psql "$DATABASE_URL_UNPOOLED" -tAc "select count(*) from information_schema.tables where table_schema='public'"` → `10` (plus drizzle's own schema elsewhere). `npm run typecheck` passes.
- [ ] **Step 6: Commit** `feat(db): schema, Neon pool client, env validation, first migration`.

---

### Task 8: Auth, seed, login

**Files:**
- Create: `src/server/auth/password.ts`, `src/server/auth/session.ts`, `src/server/auth/require-user.ts`, `src/server/auth/actions.ts`, `src/db/seed.ts`, `src/app/login/page.tsx`, `src/app/login/login-form.tsx`, `src/app/page.tsx` (redirect by role)
- Test: `src/server/auth/session.test.ts`, `src/server/auth/require-user.test.ts`

**Interfaces:**
- Produces:
  - `hashPassword(pw: string): Promise<string>`, `verifyPassword(pw: string, hash: string): Promise<boolean>` (bcryptjs, cost 10).
  - `type SessionUser = { userId: string; role: "broker" | "owner"; customerId: string | null; name: string; email: string }`.
  - `signSession(u: SessionUser, secret: string): Promise<string>` / `verifySession(token: string, secret: string): Promise<SessionUser | null>` (jose HS256, 7-day exp). Cookie `pl_session`, httpOnly, sameSite lax, secure in production.
  - `getSessionUser(): Promise<SessionUser | null>` (reads cookie), `requireUser(role?: "broker" | "owner"): Promise<SessionUser>` — no session → `redirect("/login")`; wrong role → `redirect(homeFor(user))`. `homeFor(u) = u.role === "broker" ? "/broker/policies" : "/portal/coverage"` (pure, exported for test).
  - Server actions `loginAction(prev, formData)` (Zod-validated; generic "Email or password is incorrect." on failure) and `logoutAction()`.
  - Seed (idempotent upserts): broker user "Dana Levi" `broker@policyline.test`; customer "Maple & Rye Bakery LLC" (contact "Sam Ortiz", `owner@mapleandrye.test`) with owner user; `settings` row id 1 with `as_of_on` null. Passwords per Global Constraints.

- [ ] **Step 1: Failing tests:** session round-trip returns the same `SessionUser`; tampered token → `null`; wrong secret → `null`; `homeFor` returns the two paths above.
- [ ] **Step 2: Run** `npx vitest run src/server` — FAIL. Implement. Run — PASS.
- [ ] **Step 3: Login page.** Centered white `rounded-2xl` card on `#f4f4f4`; heading "Welcome **back.**" (orange word); react-hook-form + Zod; a "Demo accounts" box listing both credential pairs with a "Use" button that fills the form.
- [ ] **Step 4: Seed and verify.** `npm run db:seed` twice → no errors, still 2 users. `npm run dev`, log in as each role in the browser → lands on its home (placeholder OK until Task 9); wrong password shows the generic error.
- [ ] **Step 5: Commit** `feat(auth): seeded demo users, signed session cookie, login`.

---

### Task 9: App shell (Corgi-style)

**Files:**
- Create: `src/components/shell/app-shell.tsx`, `src/components/shell/nav.ts`, `src/components/shell/as-of-chip.tsx`, `src/components/page-title.tsx`, `src/components/empty-state.tsx`, `src/server/settings.ts`, `src/app/broker/layout.tsx`, `src/app/portal/layout.tsx`, placeholder pages `src/app/broker/{customers,policies,integrations,settings}/page.tsx`, `src/app/portal/{coverage,endorsements,billing,documents}/page.tsx`
- Modify: `src/app/globals.css` (tokens), `src/app/layout.tsx` (fonts, `<Toaster/>`, metadata title "Policyline")

**Interfaces:**
- Consumes: `requireUser`, `logoutAction` (Task 8).
- Produces:
  - `getAsOfDate(): Promise<CalendarDate>` — `settings.as_of_on` or today in `America/New_York` (document in DECISIONS).
  - `<AppShell user nav breadcrumb asOf primaryAction?>`: shadcn `SidebarProvider` + `Sidebar variant="inset"` + `SidebarInset`. Sidebar header: square avatar + business/brokerage name + role ("Broker"/"Owner"). Group label "INSURANCE". Footer: initials avatar (orange tint), name, email, dropdown with "Log out". Top bar: `SidebarTrigger`, `Breadcrumb` "Insurance › <Page>", right side as-of chip ("As of Nov 22, 2026"), optional orange pill action.
  - `<PageTitle lead="Your" highlight="Coverage." />` → Switzer 32px / 500 / −0.8px, highlight in primary.
  - `<EmptyState icon title description action? footnote? />` per spec §10.
  - `nav.ts`: owner = Coverage (ShieldCheck) · Endorsements (Signature) · Billing (CreditCard) · Documents (Files); broker = Customers (Users) · Policies (ShieldCheck) · Integrations (Plug) · Settings (Settings).
- Fonts: Inter via `next/font/google` (`--font-inter`), Switzer via `<link rel="stylesheet" href="https://api.fontshare.com/v2/css?f[]=switzer@500,600&display=swap">` in `<head>`; CSS var `--font-display: "Switzer", var(--font-inter), sans-serif`.

- [ ] **Step 1: Tokens + fonts** in `globals.css` / root layout, exact values from Global Constraints; buttons default to `rounded-full`.
- [ ] **Step 2: Build shell, PageTitle, EmptyState, settings helper.**
- [ ] **Step 3: Layouts** — `broker/layout.tsx` calls `requireUser("broker")`, `portal/layout.tsx` calls `requireUser("owner")`, both render `AppShell`. Each placeholder page renders a `PageTitle` and an `EmptyState` with warm copy (e.g. Policies: "No policies yet." / "Issue a policy for a customer and it'll show up here.").
- [ ] **Step 4: Verify** `npm run typecheck && npm test && npm run build` → exit 0. Run dev; as owner open `/broker/policies` → redirected to `/portal/coverage`; logged out `curl -sI localhost:3000/portal/coverage` → `307` to `/login`. Screenshot both shells to `.context/m1-broker.png`, `.context/m1-owner.png` and compare side by side with `.context/corgi-shell.jpg`.
- [ ] **Step 5: Commit** `feat(ui): Corgi-style inset sidebar shell for both roles`.

---

### Task 10: Docs, first deploy, report

**Files:**
- Create: `docs/DECISIONS.md`, `README.md`

**Interfaces:** none.

- [ ] **Step 1: `docs/DECISIONS.md`** — dated entries (`2026-11-30 HH:MM`, Asia/Jerusalem) for: track choice; stack; integrations (Stripe test mode, Resend; why not Stripe emulator); money model (integer cents, append-only ledger, sign convention); proration convention (yearDays, end-exclusive, half-up); term length (broker picks, default 12 months, max 12); pricing catalog; corrections via reversal (date change + void; wrong start date = cancel & reissue, not built); overpayment → account credit + broker refund (industry sources); pay-in-full only; cancellation pro-rata (short-rate as alternative); demo clock; shared demo + reset; customer login created by broker + "View as customer"; Corgi sells direct but brief defines a broker; app name Policyline; as-of "today" in America/New_York.
- [ ] **Step 2: `README.md` skeleton** with the spec §11 sections as headings, filled where known (demo creds, how the money works summary, running locally: `cp .env.example .env.local && npm i && npm run db:migrate && npm run db:seed && npm run dev`). Note that the Neon project was linked via `neon init`.
- [ ] **Step 3: Ask Josh before anything outward-facing:** confirm (a) creating the GitHub repo `gh repo create corgi-trial --private --source=. --push` (or public — his call; reviewers need access), and (b) linking/creating the Vercel project.
- [ ] **Step 4: Deploy.** `vercel link`; add env vars for production + preview: `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `SESSION_SECRET` (`vercel env add …`); `vercel --prod`. Expected: deployment `READY`.
- [ ] **Step 5: Smoke test** the production URL: `/login` returns 200, logging in as both roles reaches each shell.
- [ ] **Step 6: Final checks and commit.** `npm run typecheck && npm test && npm run build` → exit 0. `git commit -m "docs: decision log and README skeleton"`; push.
- [ ] **Step 7: Stop and report to Josh** — what's done, test count, deployed URL, screenshots, and what's needed next (Stripe keys for M4 come later; nothing needed for M2).
