CREATE TABLE "collab_details" (
	"content_id" bigint PRIMARY KEY NOT NULL,
	"collab_type" varchar(30) NOT NULL,
	"organizer" varchar(100) NOT NULL,
	"public_contact" varchar(254) NOT NULL,
	"valid_until" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "event_details" (
	"content_id" bigint PRIMARY KEY NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"mode" varchar(20) NOT NULL,
	"location" varchar(200),
	"online_url" text
);
--> statement-breakpoint
CREATE TABLE "report_details" (
	"content_id" bigint PRIMARY KEY NOT NULL,
	"event_id" bigint,
	"activity_date" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "collab_details" ADD CONSTRAINT "collab_details_content_id_contents_id_fk" FOREIGN KEY ("content_id") REFERENCES "public"."contents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_details" ADD CONSTRAINT "event_details_content_id_contents_id_fk" FOREIGN KEY ("content_id") REFERENCES "public"."contents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_details" ADD CONSTRAINT "report_details_content_id_contents_id_fk" FOREIGN KEY ("content_id") REFERENCES "public"."contents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_details" ADD CONSTRAINT "report_details_event_id_event_details_content_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."event_details"("content_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collab_details" ADD CONSTRAINT "collab_type_check" CHECK ("collab_type" IN ('bantuan','kerjasama'));--> statement-breakpoint
ALTER TABLE "event_details" ADD CONSTRAINT "event_mode_check" CHECK ("mode" IN ('tatap_muka','daring','campuran'));--> statement-breakpoint
ALTER TABLE "event_details" ADD CONSTRAINT "event_time_check" CHECK ("ends_at" > "starts_at");--> statement-breakpoint
ALTER TABLE "collab_details" ADD CONSTRAINT "collab_valid_until_check" CHECK ("valid_until" IS NULL OR "valid_until" >= now());