CREATE TABLE "comment_moderations" (
	"comment_id" bigint NOT NULL,
	"decided_at" timestamp with time zone DEFAULT now() NOT NULL,
	"moderator_id" bigint NOT NULL,
	"action" varchar(20) NOT NULL,
	"reason" varchar(500) NOT NULL,
	CONSTRAINT "comment_moderations_comment_id_decided_at_pk" PRIMARY KEY("comment_id","decided_at")
);
--> statement-breakpoint
CREATE TABLE "comment_reports" (
	"comment_id" bigint NOT NULL,
	"reporter_id" bigint NOT NULL,
	"reason" varchar(30) NOT NULL,
	"note" varchar(500),
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	CONSTRAINT "comment_reports_comment_id_reporter_id_pk" PRIMARY KEY("comment_id","reporter_id")
);
--> statement-breakpoint
CREATE TABLE "content_moderations" (
	"content_id" bigint NOT NULL,
	"decided_at" timestamp with time zone DEFAULT now() NOT NULL,
	"moderator_id" bigint NOT NULL,
	"action" varchar(20) NOT NULL,
	"reason" varchar(500) NOT NULL,
	CONSTRAINT "content_moderations_content_id_decided_at_pk" PRIMARY KEY("content_id","decided_at")
);
--> statement-breakpoint
CREATE TABLE "content_reports" (
	"content_id" bigint NOT NULL,
	"reporter_id" bigint NOT NULL,
	"reason" varchar(30) NOT NULL,
	"note" varchar(500),
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	CONSTRAINT "content_reports_content_id_reporter_id_pk" PRIMARY KEY("content_id","reporter_id")
);
--> statement-breakpoint
ALTER TABLE "comment_moderations" ADD CONSTRAINT "comment_moderations_comment_id_comments_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."comments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comment_moderations" ADD CONSTRAINT "comment_moderations_moderator_id_users_id_fk" FOREIGN KEY ("moderator_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comment_reports" ADD CONSTRAINT "comment_reports_comment_id_comments_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."comments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comment_reports" ADD CONSTRAINT "comment_reports_reporter_id_users_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_moderations" ADD CONSTRAINT "content_moderations_content_id_contents_id_fk" FOREIGN KEY ("content_id") REFERENCES "public"."contents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_moderations" ADD CONSTRAINT "content_moderations_moderator_id_users_id_fk" FOREIGN KEY ("moderator_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_reports" ADD CONSTRAINT "content_reports_content_id_contents_id_fk" FOREIGN KEY ("content_id") REFERENCES "public"."contents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_reports" ADD CONSTRAINT "content_reports_reporter_id_users_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
INSERT INTO "actions" ("code", "category") VALUES
  ('CONTENT_REPORT','moderation'),
  ('COMMENT_REPORT','moderation'),
  ('MODERATION_DISMISS','moderation'),
  ('MODERATION_TAKEDOWN','moderation')
ON CONFLICT ("code") DO UPDATE SET "category" = EXCLUDED."category";