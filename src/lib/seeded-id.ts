/** Seeded demo data uses Stripe-style ids marked `_seed_` (`pi_seed_…`, `re_seed_…`); they don't exist in Stripe. */
export const isSeededId = (id: unknown): boolean => typeof id === "string" && id.includes("_seed_");
