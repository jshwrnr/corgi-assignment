"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { notifier } from "../email";
import { db } from "@/db";
import { requireUser } from "../auth/current-user";
import { addEndorsement, correctEffectiveDate, voidEndorsement } from "../services/endorsements";
import { getAsOfDate } from "../settings";

async function brokerCtx() {
  const user = await requireUser("broker");
  const { date } = await getAsOfDate();
  return { user, ctx: { asOf: date } };
}

function refresh(policyId: string) {
  revalidatePath(`/broker/policies/${policyId}`);
  revalidatePath("/broker/policies");
}

export async function addEndorsementAction(input: Parameters<typeof addEndorsement>[2]) {
  const { user, ctx } = await brokerCtx();
  const result = await addEndorsement(db, user, input, ctx);
  if (result.ok) {
    const lineId = result.value.lineId;
    after(() => notifier()?.endorsementAdded(input.policyId, lineId, input.idempotencyKey));
    refresh(input.policyId);
  }
  return result;
}

export async function correctEffectiveDateAction(input: Parameters<typeof correctEffectiveDate>[2]) {
  const { user, ctx } = await brokerCtx();
  const result = await correctEffectiveDate(db, user, input, ctx);
  if (result.ok) {
    const preview = result.value;
    after(() => notifier()?.endorsementCorrected(input.policyId, input.coverageLineId, preview, input.reason, input.idempotencyKey));
    refresh(input.policyId);
  }
  return result;
}

export async function voidEndorsementAction(input: Parameters<typeof voidEndorsement>[2]) {
  const { user, ctx } = await brokerCtx();
  const result = await voidEndorsement(db, user, input, ctx);
  if (result.ok) {
    const reversed = result.value.reversedChargeCents;
    after(() => notifier()?.endorsementVoided(input.policyId, input.coverageLineId, reversed, input.reason, input.idempotencyKey));
    refresh(input.policyId);
  }
  return result;
}
