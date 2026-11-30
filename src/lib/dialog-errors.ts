import { formatDate } from "@/domain/dates";

/** Refusals that mean the page's policy data is out of date: refresh it so the preview re-plans. */
const STALE_CODES = new Set(["stale_preview", "policy_cancelled", "line_voided", "already_voided", "coverage_already_active", "policy_not_found"]);

export const needsFreshData = (code: string) => STALE_CODES.has(code);

/** Formats a date that may be half-typed in a date input; never throws. */
export function tryFormatDate(value: string, fallback = "—"): string {
  try {
    return formatDate(value);
  } catch {
    return fallback;
  }
}

export const UNKNOWN_SAVE_ERROR = "We couldn't confirm this was saved. Refresh the page to check before trying again.";
