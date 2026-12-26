import type { H3Event } from 'h3'
import { discussionListQuerySchema, discussionSchema } from '../../shared/schemas/index'
import { writeAuditEntry } from '../utils/audit'
import { validateTopicSelection } from './topic.service'

export async function listDiscussions(event: H3Event) {
  const input = discussionListQuerySchema.parse(getQuery(event))
  const result = await useDatabase().query(
    `SELECT c.id,r.title,r.summary,u.display_name AS author,
            c.published_at AS "publishedAt",
            COALESCE(parent.id,topic.id) AS "topicId",
            COALESCE(parent.name_id,topic.name_id) AS "topicNameId",
            COALESCE(parent.name_en,topic.name_en) AS "topicNameEn",
            CASE WHEN parent.id IS NULL THEN NULL ELSE topic.id END AS "subtopicId",
            CASE WHEN parent.id IS NULL THEN NULL ELSE topic.name_id END AS "subtopicNameId",
            CASE WHEN parent.id IS NULL THEN NULL ELSE topic.name_en END AS "subtopicNameEn",
            COALESCE(stats.view_count,0) AS "viewCount",COALESCE(comments.count,0) AS "commentCount"
     FROM contents c
     JOIN users u ON u.id=c.owner_id
     JOIN content_topics assigned_topic ON assigned_topic.content_id=c.id
     JOIN topics topic ON topic.id=assigned_topic.topic_id
     LEFT JOIN topics parent ON parent.id=topic.parent_id
     LEFT JOIN content_stats stats ON stats.content_id=c.id
     JOIN LATERAL (
       SELECT title,summary FROM content_revisions
       WHERE content_id=c.id AND state='published'
       ORDER BY revision_no DESC LIMIT 1
     ) r ON true
     LEFT JOIN LATERAL (
       SELECT count(*)::int AS count
       FROM comments comment
       WHERE (EXISTS (SELECT 1 FROM root_comments root
                      WHERE root.comment_id=comment.id AND root.content_id=c.id)
          OR EXISTS (SELECT 1 FROM comment_replies reply
                     JOIN root_comments root ON root.comment_id=reply.parent_id
                     WHERE reply.comment_id=comment.id AND root.content_id=c.id))
         AND NOT EXISTS (SELECT 1 FROM comment_moderations moderation
                         WHERE moderation.comment_id=comment.id AND moderation.action='takedown')
         AND NOT EXISTS (SELECT 1 FROM comment_replies reply
                         JOIN comment_moderations moderation
                           ON moderation.comment_id=reply.parent_id AND moderation.action='takedown'
                         WHERE reply.comment_id=comment.id)
     ) comments ON true
     WHERE c.kind='discussion' AND c.status='published'
       AND ($1::bigint IS NULL OR topic.id=$1 OR parent.id=$1)
     ORDER BY c.published_at DESC,c.id DESC
     LIMIT 20 OFFSET $2`,
    [input.topicId ?? null, (input.page - 1) * 20]
  )
  return success(event, result.rows)
}

export async function updateDiscussion(event: H3Event) {
  const auth = requirePermission(event, 'DSK-02')
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isSafeInteger(id) || id <= 0) throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  const input = await readValidated(event, discussionSchema)

  return withTransaction(async (client) => {
    const discussion = await client.query(
      `SELECT owner_id,status FROM contents
       WHERE id=$1 AND kind='discussion'
       FOR UPDATE`,
      [id]
    )
    if (!discussion.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    if (Number(discussion.rows[0].owner_id) !== Number(auth.user.id)) {
      throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
    }
    if (discussion.rows[0].status === 'takedown') throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
    const topicId = await validateTopicSelection(client, input.topicId, input.subtopicId, 'discussion')
    const latest = await client.query(
      `SELECT COALESCE(MAX(revision_no),0)+1 AS "revisionNo"
       FROM content_revisions WHERE content_id=$1`,
      [id]
    )
    const revisionNo = Number(latest.rows[0].revisionNo)
    await client.query(
      `INSERT INTO content_revisions(content_id,revision_no,title,summary,body,state)
       VALUES($1,$2,$3,$4,$5,'published')`,
      [id, revisionNo, input.title, input.body.slice(0, 200), input.body]
    )
    await client.query('DELETE FROM content_topics WHERE content_id=$1', [id])
    await client.query('INSERT INTO content_topics(content_id,topic_id) VALUES($1,$2)', [id, topicId])
    await writeAuditEntry(event, client, auth.user.id, 'DISCUSSION_UPDATE', 'content', id)
    return success(event, { id, revisionNo })
  })
}

export async function removeDiscussion(event: H3Event) {
  const auth = requirePermission(event, 'DSK-03')
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isSafeInteger(id) || id <= 0) throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })

  await withTransaction(async (client) => {
    const discussion = await client.query(
      `SELECT owner_id FROM contents
       WHERE id=$1 AND kind='discussion'
       FOR UPDATE`,
      [id]
    )
    if (!discussion.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    if (Number(discussion.rows[0].owner_id) !== Number(auth.user.id)) {
      throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
    }
    await client.query('DELETE FROM contents WHERE id=$1', [id])
    await writeAuditEntry(event, client, auth.user.id, 'DISCUSSION_DELETE', 'content', id)
  })
  return success(event, { deleted: true })
}

export async function getDiscussionStats(event: H3Event) {
  const auth = requirePermission(event, 'DSK-05')
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isSafeInteger(id) || id <= 0) throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  const result = await useDatabase().query(
    `SELECT c.id,c.status,COALESCE(stats.view_count,0) AS "viewCount",
            COALESCE(replies.count,0) AS "replyCount",
            GREATEST(c.created_at,COALESCE(activity.last_activity,c.created_at)) AS "lastActivity"
     FROM contents c
     LEFT JOIN content_stats stats ON stats.content_id=c.id
     LEFT JOIN LATERAL (
       SELECT count(*)::int AS count
       FROM comment_replies reply
       JOIN root_comments root ON root.comment_id=reply.parent_id
       JOIN comments comment ON comment.id=reply.comment_id
       WHERE root.content_id=c.id
         AND NOT EXISTS (SELECT 1 FROM comment_moderations moderation
                         WHERE moderation.comment_id IN (root.comment_id,comment.id)
                           AND moderation.action='takedown')
     ) replies ON true
     LEFT JOIN LATERAL (
       SELECT max(comment.created_at) AS last_activity
       FROM comments comment
       WHERE (EXISTS (SELECT 1 FROM root_comments root
                      WHERE root.comment_id=comment.id AND root.content_id=c.id)
          OR EXISTS (SELECT 1 FROM comment_replies reply
                     JOIN root_comments root ON root.comment_id=reply.parent_id
                     WHERE reply.comment_id=comment.id AND root.content_id=c.id))
         AND NOT EXISTS (SELECT 1 FROM comment_moderations moderation
                         WHERE moderation.comment_id=comment.id AND moderation.action='takedown')
     ) activity ON true
     WHERE c.id=$1 AND c.kind='discussion' AND c.owner_id=$2`,
    [id, auth.user.id]
  )
  if (!result.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
  return success(event, result.rows[0])
}
