CREATE TABLE "customer_members" (
	"customer_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "customer_members_customer_id_user_id_pk" PRIMARY KEY("customer_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "customer_members" ADD CONSTRAINT "customer_members_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_members" ADD CONSTRAINT "customer_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "customer_members_user_idx" ON "customer_members" USING btree ("user_id");--> statement-breakpoint
-- Every policyholder belongs to the business their account was made for.
INSERT INTO "customer_members" ("customer_id", "user_id", "created_at") SELECT "customer_id", "id", "created_at" FROM "users" WHERE "role" = 'owner' AND "customer_id" IS NOT NULL;
