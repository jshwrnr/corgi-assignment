/** Integer number of US cents. Never a float. */
export type Cents = number;

/**
 * Pro-rates an annual amount over `days` of a `yearDays`-day year,
 * rounding half-up to the nearest cent using integer arithmetic only.
 */
export function prorate(annualCents: Cents, days: number, yearDays: number): Cents {
  for (const [name, v] of [["annualCents", annualCents], ["days", days], ["yearDays", yearDays]] as const) {
    if (!Number.isInteger(v) || v < 0) throw new Error(`prorate: ${name} must be a non-negative integer, got ${v}`);
  }
  if (yearDays === 0) throw new Error("prorate: yearDays must be positive");
  return Math.floor((2 * annualCents * days + yearDays) / (2 * yearDays));
}

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const usdWhole = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export function formatUSD(cents: Cents, opts: { trimZeroCents?: boolean } = {}): string {
  const abs = Math.abs(cents);
  const fmt = opts.trimZeroCents && abs % 100 === 0 ? usdWhole : usd;
  const body = fmt.format(abs / 100);
  return cents < 0 ? `-${body}` : body;
}
