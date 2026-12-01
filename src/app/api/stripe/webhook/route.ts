import { after } from "next/server";
import { db } from "@/db";
import { notifier } from "@/server/email";
import { getEnv } from "@/env";
import { handleStripeEvent, type StripeEventLike } from "@/server/services/stripe-events";
import { getAsOfDateForPolicy } from "@/server/settings";
import { withSeedSupport } from "@/server/stripe/seed-gateway";
import { stripe, stripeGateway } from "@/server/stripe/stripe-gateway";

/** Stripe → app. The raw body is verified against the webhook signing secret before anything is trusted. */
export async function POST(request: Request) {
  const secret = getEnv().STRIPE_WEBHOOK_SECRET;
  const signature = request.headers.get("stripe-signature");
  if (!secret || !signature) return new Response("Missing signature", { status: 400 });

  const body = await request.text();
  let event: StripeEventLike;
  try {
    event = stripe().webhooks.constructEvent(body, signature, secret) as unknown as StripeEventLike;
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }

  // Booked on the policy's organization's clock. Our Checkout sessions and refunds carry the policy id in metadata.
  const metadata = (event.data.object as { metadata?: { policyId?: unknown } }).metadata;
  const policyId = typeof metadata?.policyId === "string" && /^[0-9a-f-]{36}$/i.test(metadata.policyId) ? metadata.policyId : null;
  const { date } = await getAsOfDateForPolicy(policyId);
  // Emails are queued and sent after Stripe gets its 200.
  const queued: (() => Promise<void>)[] = [];
  // Registered first so queued emails still go out even if handling throws after a payment was booked.
  after(async () => {
    for (const send of queued) await send();
  });
  const n = notifier();
  const result = await handleStripeEvent(
    db,
    event,
    { asOf: date },
    n
      ? {
          paymentReceived: async (policyId, paymentId) => {
            queued.push(() => n.paymentReceived(policyId, paymentId));
          },
          refundSent: async (policyId, refundId) => {
            queued.push(() => n.refundSent(policyId, refundId));
          },
        }
      : undefined,
    withSeedSupport(stripeGateway),
  );

  return Response.json({ received: true, duplicate: result.duplicate });
}
