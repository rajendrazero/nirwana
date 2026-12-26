ALTER TABLE "topics" ALTER COLUMN "name_id" SET DATA TYPE varchar(50);--> statement-breakpoint
ALTER TABLE "topics" ALTER COLUMN "name_en" SET DATA TYPE varchar(50);--> statement-breakpoint
CREATE UNIQUE INDEX "topics_name_id_lower_uidx" ON "topics" USING btree (lower("name_id"));--> statement-breakpoint
CREATE UNIQUE INDEX "topics_name_en_lower_uidx" ON "topics" USING btree (lower("name_en"));--> statement-breakpoint
INSERT INTO "topic_scopes" ("topic_id","kind")
SELECT "topics"."id",'discussion'
FROM "topics"
WHERE "topics"."parent_id" IS NULL
  AND EXISTS (
    SELECT 1 FROM "topic_scopes"
    WHERE "topic_scopes"."topic_id"="topics"."id" AND "topic_scopes"."kind"='article'
  )
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "actions" ("code","category") VALUES
  ('TOPIC_CREATE','content'),
  ('TOPIC_UPDATE','content'),
  ('TOPIC_DELETE','content')
ON CONFLICT ("code") DO UPDATE SET "category"=EXCLUDED."category";