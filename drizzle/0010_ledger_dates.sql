-- Two dates that used to share one name. "effective_on" on a ledger entry was the date it was posted (the demo
-- clock's today), while the coverage start date the amount depends on lived only in the explanation JSON.
ALTER TABLE "ledger_entries" RENAME COLUMN "effective_on" TO "posted_on";--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD COLUMN "coverage_effective_on" date;--> statement-breakpoint
-- Charges and their reversals recorded the coverage start date in explanation.inputs.effectiveOn.
UPDATE "ledger_entries"
SET "coverage_effective_on" = ("explanation" -> 'inputs' ->> 'effectiveOn')::date
WHERE "type" IN ('premium_charge', 'endorsement_charge', 'correction_charge', 'correction_reversal', 'void_reversal')
  AND "explanation" -> 'inputs' ->> 'effectiveOn' ~ '^\d{4}-\d{2}-\d{2}$';
