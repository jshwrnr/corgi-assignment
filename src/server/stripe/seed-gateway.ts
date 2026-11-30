import type { PaymentsGateway } from "./gateway";

/** Seeded demo data uses ids marked `_seed_`; they don't exist in Stripe. */
export const isSeededId = (id: string | null | undefined) => !!id && id.includes("_seed_");

/** Used while seeding: no Stripe calls, ids clearly marked as seeded. */
export const seedGateway: PaymentsGateway = {
  async createCheckoutSession() {
    const id = `cs_seed_${crypto.randomUUID()}`;
    return { id, url: `/portal/billing?seeded=${id}` };
  },
  async expireCheckoutSession() {
    return "expired";
  },
  async createRefund() {
    return { id: `re_seed_${crypto.randomUUID()}`, status: "succeeded" };
  },
};

/**
 * Wraps the real gateway so actions on seeded payments (refunding a seeded payment, closing a seeded
 * checkout page) are simulated locally instead of sending fake ids to Stripe.
 */
export function withSeedSupport(real: PaymentsGateway): PaymentsGateway {
  return {
    createCheckoutSession: (a) => real.createCheckoutSession(a),
    expireCheckoutSession: (id) => (isSeededId(id) ? seedGateway.expireCheckoutSession(id) : real.expireCheckoutSession(id)),
    createRefund: (a) => (isSeededId(a.paymentIntentId) ? seedGateway.createRefund(a) : real.createRefund(a)),
  };
}
