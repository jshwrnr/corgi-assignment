"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { notifier } from "../email";
import { db } from "@/db";
import { requireUser } from "../auth/current-user";
import { closeOpenCheckouts } from "../services/checkout";
import { addEndorsement, correctEffectiveDate, voidEndorsement } from "../services/endorsements";
import { withSeedSupport } from "../stripe/seed-gateway";
import { stripeGateway } from "../stripe/stripe-gateway";
import { getAsOfDateFor } from "../settings";

async function brokerCtx() {
  const user = await requireUser("broker");
  const { date } = await getAsOfDateFor(user);
  return { user, ctx: { asOf: date } };
}

/**
 * After a saved change: a payment page the customer already opened would still charge the old amount, so close it
 * (their next "Pay" opens one at the new amount). Then refresh the broker's pages.
 */
async function afterChange(policyId: string, what: string) {
  await closeOpenCheckouts(db, withSeedSupport(stripeGateway), policyId, what).catch((e) => console.error(`Couldn't close checkout pages after ${what}`, e));
  revalidatePath(`/broker/policies/${policyId}`);
  revalidatePath("/broker/policies");
}

export async function addEndorsementAction(input: Parameters<typeof addEndorsement>[2]) {
  const { user, ctx } = await brokerCtx();
  const result = await addEndorsement(db, user, input, ctx);
  if (result.ok) {
    const lineId = result.value.lineId;
    after(() => notifier()?.endorsementAdded(input.policyId, lineId, input.idempotencyKey));
    await afterChange(input.policyId, "coverage was added");
  }
  return result;
}

export async function correctEffectiveDateAction(input: Parameters<typeof correctEffectiveDate>[2]) {
  const { user, ctx } = await brokerCtx();
  const result = await correctEffectiveDate(db, user, input, ctx);
  if (result.ok) {
    const preview = result.value;
    after(() => notifier()?.endorsementCorrected(input.policyId, input.coverageLineId, preview, input.reason, input.idempotencyKey));
    await afterChange(input.policyId, "a coverage start date was corrected");
  }
  return result;
}

export async function voidEndorsementAction(input: Parameters<typeof voidEndorsement>[2]) {
  const { user, ctx } = await brokerCtx();
  const result = await voidEndorsement(db, user, input, ctx);
  if (result.ok) {
    const reversed = result.value.reversedChargeCents;
    after(() => notifier()?.endorsementVoided(input.policyId, input.coverageLineId, reversed, input.reason, input.idempotencyKey));
    await afterChange(input.policyId, "coverage was removed");
  }
  return result;
}
