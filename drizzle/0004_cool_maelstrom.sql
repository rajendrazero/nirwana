CREATE TABLE "addresses" (
	"user_id" bigint PRIMARY KEY NOT NULL,
	"region_code" varchar(20) NOT NULL,
	"postal_code" varchar(5) NOT NULL,
	"street_enc" text NOT NULL,
	"rt_enc" text,
	"rw_enc" text,
	"landmark_enc" text,
	"lat_enc" text NOT NULL,
	"lng_enc" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "memberships" (
	"user_id" bigint NOT NULL,
	"consented_at" timestamp with time zone DEFAULT now() NOT NULL,
	"consent_version" integer DEFAULT 1 NOT NULL,
	"withdrawn_at" timestamp with time zone,
	CONSTRAINT "memberships_user_id_consented_at_pk" PRIMARY KEY("user_id","consented_at")
);
--> statement-breakpoint
CREATE TABLE "regions" (
	"code" varchar(20) PRIMARY KEY NOT NULL,
	"name" varchar(150) NOT NULL,
	"parent_code" varchar(20)
);
--> statement-breakpoint
ALTER TABLE "addresses" ADD CONSTRAINT "addresses_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "addresses" ADD CONSTRAINT "addresses_region_code_regions_code_fk" FOREIGN KEY ("region_code") REFERENCES "public"."regions"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "regions" ADD CONSTRAINT "regions_parent_code_regions_code_fk" FOREIGN KEY ("parent_code") REFERENCES "public"."regions"("code") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "memberships_active_user" ON "memberships" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "memberships_one_active_per_user" ON "memberships" ("user_id") WHERE "withdrawn_at" IS NULL;--> statement-breakpoint
ALTER TABLE "addresses" ADD CONSTRAINT "postal_code_check" CHECK ("postal_code" ~ '^[0-9]{5}$');