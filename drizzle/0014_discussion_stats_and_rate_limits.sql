CREATE TABLE "content_stats" (
	"content_id" bigint PRIMARY KEY NOT NULL,
	"view_count" bigint DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rate_limits" (
	"bucket" varchar(150) NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"hits" integer NOT NULL,
	CONSTRAINT "rate_limits_bucket_window_start_pk" PRIMARY KEY("bucket","window_start")
);
--> statement-breakpoint
ALTER TABLE "content_stats" ADD CONSTRAINT "content_stats_content_id_contents_id_fk" FOREIGN KEY ("content_id") REFERENCES "public"."contents"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
INSERT INTO "actions" ("code","category") VALUES
  ('COMMENT_UPDATE','interaction'),
  ('DISCUSSION_UPDATE','interaction'),
  ('DISCUSSION_DELETE','interaction')
ON CONFLICT ("code") DO UPDATE SET "category"=EXCLUDED."category";