import { db } from "@/db";
import { getEnv } from "@/env";
import { handleStripeEvent, type StripeEventLike } from "@/server/services/stripe-events";
import { getAsOfDate } from "@/server/settings";
import { stripe } from "@/server/stripe/stripe-gateway";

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

  const { date } = await getAsOfDate();
  const result = await handleStripeEvent(db, event, { asOf: date });
  return Response.json({ received: true, duplicate: result.duplicate });
}
