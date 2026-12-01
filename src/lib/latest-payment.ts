/** Where the customer's newest payment stands: still being confirmed, paid, or failed. */
export type LatestPayment = "waiting" | "paid" | "failed" | "none";

/** From a policy's (or several policies') payments, the state of the newest incoming one. */
export function latestPayment(payments: { direction: "in" | "out"; status: string; createdAt: string }[]): LatestPayment {
  const newest = payments.filter((p) => p.direction === "in").sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (!newest) return "none";
  if (newest.status === "pending" || newest.status === "processing") return "waiting";
  return newest.status === "succeeded" ? "paid" : "failed";
}
