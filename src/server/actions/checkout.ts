"use server";

import { headers } from "next/headers";
import { db } from "@/db";
import { requireUser } from "../auth/current-user";
import { startCheckout } from "../services/checkout";
import { withSeedSupport } from "../stripe/seed-gateway";
import { stripeGateway } from "../stripe/stripe-gateway";

async function requestOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function startCheckoutAction(input: Parameters<typeof startCheckout>[3]) {
  const user = await requireUser("owner");
  return startCheckout(db, withSeedSupport(stripeGateway), user, input, { origin: await requestOrigin() });
}
