/**
 * A moment (payment, email, webhook) as US Eastern wall-clock time, the business's time zone (DECISIONS.md).
 * Fixed rather than the runtime's zone, so the server render (UTC on Vercel) and the browser agree.
 */
const formatters = {
  withYear: new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York", timeZoneName: "short" }),
  withSeconds: new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit", timeZone: "America/New_York", timeZoneName: "short" }),
};

export function formatMoment(iso: string, style: keyof typeof formatters = "withYear"): string {
  return formatters[style].format(new Date(iso));
}
