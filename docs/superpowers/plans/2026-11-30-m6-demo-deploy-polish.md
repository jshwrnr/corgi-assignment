# Milestone 6 — Demo Data, Reset, Deploy & Submission Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** A reviewer opens the deployed app and finds a ready-made debrief scenario (policy paid, Cyber endorsement paid, not yet corrected), can try everything, and a broker can put it all back with **Reset demo** before the debrief. The README, decision log, video script and evidence are ready for submission.

**Architecture:** `src/server/demo/seed-scenario.ts` builds the scenarios through the real services (so every row, event and explanation is genuine), with payments booked through `handleStripeEvent` using clearly-marked seeded events (no Stripe call). `resetDemo(db, actor)` wipes customers → policies → ledger (cascade order around the restrictive `created_by` FK), keeps `integration_events` (evidence survives), re-creates the demo users and scenarios, and sets the demo clock. Sessions are re-checked against the users table so a reset logs stale owners out cleanly.

**Spec:** §8.1 (seed cases, Reset demo), §11 (README sections). M5 ledger: `.superpowers/sdd/2026-11-30-m5-emails-and-evidence/progress.md`.

## Global Constraints
- Seeded data goes through the same services as real use (no hand-written ledger rows).
- Reset never deletes `integration_events`; it never runs for owners.
- Demo credentials stay `broker@policyline.test / demo-broker-2026`, `owner@mapleandrye.test / demo-owner-2026`.
- No real personal data in seeds, README or screenshots.

## Seed cases (dates relative to the clock: scenario start = 2026-10-01)
1. **Maple & Rye Bakery LLC** (demo owner login) — the debrief: GL issued 2026-10-01, paid (card); Cyber endorsed effective 2026-11-01, paid; clock set to 2026-11-22 ("three weeks later"), not yet corrected.
2. **Brightside Coffee Co.** — card declined (Failed, "Your card was declined."), $1,800.00 still due.
3. **Harbor Point Studio** — paid policy cancelled 2027-01-01 with pro-rata credit and refund booked.

## Review Focus
1. Reset while a reviewer is logged in as an owner whose customer was deleted → redirected to login, no crash.
2. Reset twice in a row → same clean state, no FK errors.
3. Seed runs on an empty production database (fresh deploy) via `npm run db:seed`.
4. Demo clock after reset = 2026-11-22; corrections then post on that date.
5. Seeded payments look identical to real ones on the statement (Stripe-style reference marked "seeded").

### Task 1: Scenario seeding + Reset demo
`seedDemo(db, { asOf })`, `resetDemo(db, actor)`, broker Settings "Reset demo" card with confirm dialog; `npm run db:seed` calls `seedDemo`. getSessionUser verifies the user still exists. Tests on PGlite: seed produces the three cases with exact balances (Maple 0, Brightside 180000, Harbor Point credit refunded → 0); reset twice; owner session of a deleted user → null.

### Task 2: Polish pass
Deferred minors that matter for the debrief: endorsement feed "Changed on"; safe dates in customer copy; breakdown keys; compact card no breakdown; CheckoutReturn only after `?checkout=success`; cancelled policy marker in coverage table; refund-created id fallback. Visual pass on every page at 1280px and 390px (mobile).

### Task 3: Deploy
Clean reinstall (lockfile), migrations on Neon, Vercel env vars (with Josh), production Stripe webhook endpoint (with Josh), seed production, smoke test both roles + a test payment on the live URL.

### Task 4: Submission pack
README complete (try-it-in-2-minutes walkthrough of the debrief, how the money works with the worked example, how I made it understandable, edge cases, what I'd build next, how I used AI); DECISIONS final entries; `docs/VIDEO-SCRIPT.md` (≤5 min, beat by beat); `docs/EVIDENCE.md` (what to screenshot/link); final whole-branch review; push; PR ready.
