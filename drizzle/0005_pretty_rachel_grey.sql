ALTER TABLE "payments" ADD COLUMN "failure_kind" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "checkout_closed_at" timestamp with time zone;