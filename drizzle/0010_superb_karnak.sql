CREATE TABLE "content_revision_metadata" (
	"content_id" bigint NOT NULL,
	"revision_no" integer NOT NULL,
	"metadata" jsonb NOT NULL,
	CONSTRAINT "content_revision_metadata_content_id_revision_no_pk" PRIMARY KEY("content_id","revision_no")
);
--> statement-breakpoint
ALTER TABLE "content_revision_metadata" ADD CONSTRAINT "content_revision_metadata_content_id_revision_no_content_revisions_content_id_revision_no_fk" FOREIGN KEY ("content_id","revision_no") REFERENCES "public"."content_revisions"("content_id","revision_no") ON DELETE cascade ON UPDATE no action;