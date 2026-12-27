import type { H3Event } from 'h3'
import { searchQuerySchema } from '../../shared/schemas/index'

export async function search(event: H3Event) {
  const parsed = await searchQuerySchema.safeParseAsync(getQuery(event))
  if (!parsed.success) throw parsed.error

  const { q, kind, topicId, sort, page } = parsed.data
  const result = await useDatabase().query(
    `SELECT c.id,c.kind,revision.title,revision.summary,u.display_name AS author,
            c.published_at AS "publishedAt"
       FROM contents c
       JOIN users u ON u.id=c.owner_id
       JOIN content_revisions revision
         ON revision.content_id=c.id AND revision.state='published'
        AND NOT EXISTS (
          SELECT 1 FROM content_revisions newer
          WHERE newer.content_id=revision.content_id
            AND newer.state='published'
            AND newer.revision_no>revision.revision_no
        )
      WHERE c.status='published'
        AND ($1::text IS NULL OR c.kind=$1)
        AND to_tsvector('simple',revision.title || ' ' || revision.summary)
          @@ plainto_tsquery('simple',$2)
        AND (
          $3::bigint IS NULL OR EXISTS (
            SELECT 1 FROM content_topics assigned_topic
            WHERE assigned_topic.content_id=c.id AND assigned_topic.topic_id=$3
          )
        )
      ORDER BY
        CASE WHEN $4='relevance' THEN
          ts_rank(
            to_tsvector('simple',revision.title || ' ' || revision.summary),
            plainto_tsquery('simple',$2)
          )*4
          + CASE
              WHEN lower(revision.title)=lower($2) THEN 4
              WHEN strpos(lower(revision.title),lower($2))=1 THEN 2
              WHEN strpos(lower(revision.title),lower($2))>0 THEN 1
              ELSE 0
            END
          ELSE NULL
        END DESC,
        c.published_at DESC,c.id DESC
      LIMIT 20 OFFSET $5`,
    [kind ?? null, q, topicId ?? null, sort, (page - 1) * 20]
  )

  return success(event, result.rows)
}
