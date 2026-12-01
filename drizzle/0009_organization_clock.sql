-- The demo clock moves from one shared row to each organization, so one brokerage moving its clock forward can't
-- hold another's back. Every organization starts from the shared clock's current value.
ALTER TABLE "organizations" ADD COLUMN "as_of_on" date;--> statement-breakpoint
UPDATE "organizations" SET "as_of_on" = (SELECT "as_of_on" FROM "settings" WHERE "id" = 1);--> statement-breakpoint
DROP TABLE "settings" CASCADE;
