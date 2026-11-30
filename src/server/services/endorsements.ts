import { eq } from "drizzle-orm";
import { z } from "zod";
import { coverageLines } from "@/db/schema";
import { COVERAGES } from "@/domain/catalog";
import { currentEffectiveOn } from "@/domain/charge-in-force";
import { type CorrectionPreview, planEffectiveDateCorrection } from "@/domain/correction";
import type { CalendarDate } from "@/domain/dates";
import { planEndorsement } from "@/domain/endorsement";
import type { Cents } from "@/domain/money";
import { err, ok, type Result } from "@/domain/result";
import type { CoverageCode } from "@/domain/types";
import { planVoid } from "@/domain/void";
import { calendarDate, idempotencyKey, reason } from "@/lib/validation";
import type { SessionUser } from "../auth/session";
import type { AppDb } from "../db-types";
import { postChange } from "../ledger/post";
import { STALE_PREVIEW_MESSAGE, withLockedPolicy } from "./locked";

type Ctx = { asOf: CalendarDate };
const brokerOnly = (actor: SessionUser) => (actor.role === "broker" ? null : err<never>("forbidden", "Only brokers can change policies."));
const invalid = (e: z.ZodError) => err<never>("invalid_input", e.issues[0]?.message ?? "Check the form.");

const addOnCode = z.enum(["hnoa", "cyber", "increased_limits"] satisfies CoverageCode[]);

export const addEndorsementInput = z.object({
  policyId: z.uuid(),
  coverageCode: addOnCode,
  effectiveOn: calendarDate,
  expectedChargeCents: z.number().int(),
  idempotencyKey,
});

export async function addEndorsement(
  db: AppDb,
  actor: SessionUser,
  raw: z.input<typeof addEndorsementInput>,
  ctx: Ctx,
): Promise<Result<{ lineId: string; chargeCents: Cents }>> {
  const denied = brokerOnly(actor);
  if (denied) return denied;
  const parsed = addEndorsementInput.safeParse(raw);
  if (!parsed.success) return invalid(parsed.error);
  const input = parsed.data;

  return withLockedPolicy(db, actor, { policyId: input.policyId, idempotencyKey: input.idempotencyKey, action: "add_endorsement" }, async (tx, snapshot) => {
    const lineId = crypto.randomUUID();
    const annualPremiumCents = COVERAGES[input.coverageCode].annualPremiumCents;
    const plan = planEndorsement(snapshot, { coverageLineId: lineId, coverageCode: input.coverageCode, annualPremiumCents, effectiveOn: input.effectiveOn });
    if (!plan.ok) return plan;
    if (plan.value.amountCents !== input.expectedChargeCents) return err("stale_preview", STALE_PREVIEW_MESSAGE);

    await tx.insert(coverageLines).values({
      id: lineId,
      policyId: snapshot.id,
      coverageCode: input.coverageCode,
      annualPremiumCents,
      effectiveOn: input.effectiveOn,
      source: "endorsement",
    });
    await postChange(tx, {
      policyId: snapshot.id,
      actorId: actor.userId,
      asOf: ctx.asOf,
      event: { type: "endorsement_added", after: { coverageCode: input.coverageCode, effectiveOn: input.effectiveOn, chargeCents: plan.value.amountCents } },
      drafts: plan.value.entries,
    });
    return ok({ lineId, chargeCents: plan.value.amountCents });
  });
}

export const correctEffectiveDateInput = z.object({
  policyId: z.uuid(),
  coverageLineId: z.uuid(),
  newEffectiveOn: calendarDate,
  reason,
  expectedChargeEntryId: z.uuid(),
  expectedNewChargeCents: z.number().int(),
  idempotencyKey,
});

/** Spec §5.6A, the debrief flow: reverse the charge in force, charge again from the corrected date. */
export async function correctEffectiveDate(
  db: AppDb,
  actor: SessionUser,
  raw: z.input<typeof correctEffectiveDateInput>,
  ctx: Ctx,
): Promise<Result<CorrectionPreview>> {
  const denied = brokerOnly(actor);
  if (denied) return denied;
  const parsed = correctEffectiveDateInput.safeParse(raw);
  if (!parsed.success) return invalid(parsed.error);
  const input = parsed.data;

  return withLockedPolicy(db, actor, { policyId: input.policyId, idempotencyKey: input.idempotencyKey, action: "correct_effective_date" }, async (tx, snapshot) => {
    const plan = planEffectiveDateCorrection(snapshot, { coverageLineId: input.coverageLineId, newEffectiveOn: input.newEffectiveOn });
    if (!plan.ok) return plan;
    const [reversal] = plan.value.entries;
    if (reversal.reversesEntryId !== input.expectedChargeEntryId || plan.value.preview.newChargeCents !== input.expectedNewChargeCents) {
      return err("stale_preview", STALE_PREVIEW_MESSAGE);
    }
    const line = snapshot.lines.find((l) => l.id === input.coverageLineId)!;
    const p = plan.value.preview;
    await postChange(tx, {
      policyId: snapshot.id,
      actorId: actor.userId,
      asOf: ctx.asOf,
      event: {
        type: "endorsement_corrected",
        reason: input.reason,
        before: { coverageCode: line.coverageCode, effectiveOn: p.oldEffectiveOn, chargeCents: p.oldChargeCents, balanceCents: p.balanceBeforeCents },
        after: { coverageCode: line.coverageCode, effectiveOn: p.newEffectiveOn, chargeCents: p.newChargeCents, netCents: p.netCents, balanceCents: p.balanceAfterCents },
      },
      drafts: plan.value.entries,
    });
    await tx.update(coverageLines).set({ effectiveOn: p.newEffectiveOn }).where(eq(coverageLines.id, line.id));
    return ok(p);
  });
}

export const voidEndorsementInput = z.object({
  policyId: z.uuid(),
  coverageLineId: z.uuid(),
  reason,
  expectedChargeEntryId: z.uuid(),
  idempotencyKey,
});

/** Spec §5.6B: remove an endorsement added by mistake — reverse its charge in force, mark the line voided. */
export async function voidEndorsement(
  db: AppDb,
  actor: SessionUser,
  raw: z.input<typeof voidEndorsementInput>,
  ctx: Ctx,
): Promise<Result<{ reversedChargeCents: Cents }>> {
  const denied = brokerOnly(actor);
  if (denied) return denied;
  const parsed = voidEndorsementInput.safeParse(raw);
  if (!parsed.success) return invalid(parsed.error);
  const input = parsed.data;

  return withLockedPolicy(db, actor, { policyId: input.policyId, idempotencyKey: input.idempotencyKey, action: "void_endorsement" }, async (tx, snapshot) => {
    const plan = planVoid(snapshot, { coverageLineId: input.coverageLineId });
    if (!plan.ok) return plan;
    if (plan.value.entries[0].reversesEntryId !== input.expectedChargeEntryId) return err("stale_preview", STALE_PREVIEW_MESSAGE);
    const line = snapshot.lines.find((l) => l.id === input.coverageLineId)!;
    await postChange(tx, {
      policyId: snapshot.id,
      actorId: actor.userId,
      asOf: ctx.asOf,
      event: {
        type: "endorsement_voided",
        reason: input.reason,
        before: { coverageCode: line.coverageCode, effectiveOn: currentEffectiveOn(snapshot, line.id), chargeCents: plan.value.preview.reversedChargeCents },
        after: { balanceCents: plan.value.preview.balanceAfterCents },
      },
      drafts: plan.value.entries,
    });
    await tx.update(coverageLines).set({ status: "voided" }).where(eq(coverageLines.id, line.id));
    return ok({ reversedChargeCents: plan.value.preview.reversedChargeCents });
  });
}
