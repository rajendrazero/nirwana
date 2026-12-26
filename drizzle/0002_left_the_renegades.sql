CREATE TABLE "chapter_reviews" (
	"content_id" bigint NOT NULL,
	"chapter_no" integer NOT NULL,
	"revision_no" integer NOT NULL,
	"reviewer_id" bigint NOT NULL,
	"approved" boolean NOT NULL,
	"reason" text,
	"decided_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chapter_reviews_content_id_chapter_no_revision_no_pk" PRIMARY KEY("content_id","chapter_no","revision_no")
);
--> statement-breakpoint
CREATE TABLE "chapter_revisions" (
	"content_id" bigint NOT NULL,
	"chapter_no" integer NOT NULL,
	"revision_no" integer NOT NULL,
	"title" varchar(150) NOT NULL,
	"body" text NOT NULL,
	"state" varchar(30) NOT NULL,
	CONSTRAINT "chapter_revisions_content_id_chapter_no_revision_no_pk" PRIMARY KEY("content_id","chapter_no","revision_no")
);
--> statement-breakpoint
CREATE TABLE "chapters" (
	"content_id" bigint NOT NULL,
	"chapter_no" integer NOT NULL,
	CONSTRAINT "chapters_content_id_chapter_no_pk" PRIMARY KEY("content_id","chapter_no")
);
--> statement-breakpoint
CREATE TABLE "poll_details" (
	"content_id" bigint PRIMARY KEY NOT NULL,
	"description" varchar(1000),
	"ends_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "poll_options" (
	"poll_id" bigint NOT NULL,
	"option_no" integer NOT NULL,
	"label" varchar(100) NOT NULL,
	CONSTRAINT "poll_options_poll_id_option_no_pk" PRIMARY KEY("poll_id","option_no")
);
--> statement-breakpoint
CREATE TABLE "votes" (
	"poll_id" bigint NOT NULL,
	"user_id" bigint NOT NULL,
	"option_no" integer NOT NULL,
	CONSTRAINT "votes_poll_id_user_id_pk" PRIMARY KEY("poll_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "work_details" (
	"content_id" bigint PRIMARY KEY NOT NULL,
	"work_type" varchar(30) NOT NULL,
	"content_warning" varchar(100)
);
--> statement-breakpoint
ALTER TABLE "chapter_reviews" ADD CONSTRAINT "chapter_reviews_reviewer_id_users_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chapter_revisions" ADD CONSTRAINT "chapter_revisions_content_id_work_details_content_id_fk" FOREIGN KEY ("content_id") REFERENCES "public"."work_details"("content_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chapters" ADD CONSTRAINT "chapters_content_id_work_details_content_id_fk" FOREIGN KEY ("content_id") REFERENCES "public"."work_details"("content_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "poll_details" ADD CONSTRAINT "poll_details_content_id_contents_id_fk" FOREIGN KEY ("content_id") REFERENCES "public"."contents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "poll_options" ADD CONSTRAINT "poll_options_poll_id_poll_details_content_id_fk" FOREIGN KEY ("poll_id") REFERENCES "public"."poll_details"("content_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "votes" ADD CONSTRAINT "votes_poll_id_poll_details_content_id_fk" FOREIGN KEY ("poll_id") REFERENCES "public"."poll_details"("content_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "votes" ADD CONSTRAINT "votes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_details" ADD CONSTRAINT "work_details_content_id_contents_id_fk" FOREIGN KEY ("content_id") REFERENCES "public"."contents"("id") ON DELETE cascade ON UPDATE no action;