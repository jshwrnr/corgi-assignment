CREATE TABLE "organization_members" (
	"organization_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organization_members_organization_id_user_id_pk" PRIMARY KEY("organization_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "organizations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
-- Everything that exists today belongs to the one brokerage the app had before organizations (Harbor Lane Insurance).
INSERT INTO "organizations" ("id", "name") VALUES ('2007303d-30b3-4561-9a57-39ffd252dff9', 'Harbor Lane Insurance');--> statement-breakpoint
INSERT INTO "organization_members" ("organization_id", "user_id") SELECT '2007303d-30b3-4561-9a57-39ffd252dff9', "id" FROM "users" WHERE "role" = 'broker';--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "organization_id" uuid;--> statement-breakpoint
UPDATE "customers" SET "organization_id" = '2007303d-30b3-4561-9a57-39ffd252dff9';--> statement-breakpoint
ALTER TABLE "customers" ALTER COLUMN "organization_id" SET NOT NULL;--> statement-breakpoint
-- Transitional: the deployed build predates organizations and inserts customers without one. Until it's replaced,
-- those land in Harbor Lane (its only brokerage). Drop this default in a follow-up migration once the new build is live.
ALTER TABLE "customers" ALTER COLUMN "organization_id" SET DEFAULT '2007303d-30b3-4561-9a57-39ffd252dff9';--> statement-breakpoint
ALTER TABLE "integration_events" ADD COLUMN "organization_id" uuid;--> statement-breakpoint
UPDATE "integration_events" SET "organization_id" = '2007303d-30b3-4561-9a57-39ffd252dff9';--> statement-breakpoint
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "organization_members_user_idx" ON "organization_members" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "customers_organization_idx" ON "customers" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "integration_events_organization_idx" ON "integration_events" USING btree ("organization_id");