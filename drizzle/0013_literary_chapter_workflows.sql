ALTER TABLE "chapter_reviews" ADD CONSTRAINT "chapter_reviews_content_id_chapter_no_revision_no_chapter_revisions_content_id_chapter_no_revision_no_fk" FOREIGN KEY ("content_id","chapter_no","revision_no") REFERENCES "public"."chapter_revisions"("content_id","chapter_no","revision_no") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chapter_revisions" ADD CONSTRAINT "chapter_revisions_content_id_chapter_no_chapters_content_id_chapter_no_fk" FOREIGN KEY ("content_id","chapter_no") REFERENCES "public"."chapters"("content_id","chapter_no") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "chapter_revisions_state_idx" ON "chapter_revisions" USING btree ("state");
--> statement-breakpoint
INSERT INTO "actions" ("code","category") VALUES
  ('CHAPTER_CREATE','content'),
  ('CHAPTER_UPDATE','content'),
  ('CHAPTER_SUBMIT','content'),
  ('CHAPTER_REVIEW','content')
ON CONFLICT ("code") DO UPDATE SET "category"=EXCLUDED."category";