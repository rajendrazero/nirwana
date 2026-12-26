import type { H3Event } from 'h3'
import { abuseReportSchema, moderationDecisionSchema } from '../../shared/schemas/index'
import { writeAuditEntry } from '../utils/audit'

const PERMISSION_BY_KIND: Record<string, string> = {
  article: 'ART-11',
  literary: 'SEN-06',
  discussion: 'DSK-04',
  poll: 'VOT-04',
  collaboration: 'BKS-02',
  event: 'EVT-04',
  report: 'LAP-04'
}

function assertCanModerate(event: H3Event, kind: string) {
  const permission = PERMISSION_BY_KIND[kind]
  if (!permission) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
  return requirePermission(event, permission)
}

export async function submitAbuseReport(event: H3Event) {
  const auth = requireAuth(event)
  const input = await readValidated(event, abuseReportSchema)

  return withTransaction(async (client) => {
    let result
    let actionCode: string
    if (input.targetType === 'content') {
      const target = await client.query(
        `SELECT c.id FROM contents c
         WHERE c.id=$1 AND c.status <> 'takedown'
           AND (c.status='published' OR EXISTS (
             SELECT 1 FROM content_revisions cr
             WHERE cr.content_id=c.id AND cr.state='published'
           ))
         FOR UPDATE OF c`,
        [input.targetId]
      )
      if (!target.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })

      result = await client.query(
        `INSERT INTO content_reports(content_id,reporter_id,reason,note)
         VALUES($1,$2,$3,$4)
         ON CONFLICT (content_id,reporter_id) DO NOTHING
         RETURNING content_id`,
        [input.targetId, auth.user.id, input.reason, input.note || null]
      )
      actionCode = 'CONTENT_REPORT'
    } else {
      const target = await client.query(
        `SELECT c.id
         FROM comments c
         JOIN LATERAL (
           SELECT content_id FROM root_comments WHERE comment_id=c.id
           UNION ALL
           SELECT parent.content_id
           FROM comment_replies reply
           JOIN root_comments parent ON parent.comment_id=reply.parent_id
           WHERE reply.comment_id=c.id
         ) placement ON true
         JOIN contents content ON content.id=placement.content_id AND content.status <> 'takedown'
           AND (content.status='published' OR EXISTS (
             SELECT 1 FROM content_revisions revision
             WHERE revision.content_id=content.id AND revision.state='published'
           ))
         WHERE c.id=$1
           AND NOT EXISTS (
             SELECT 1 FROM comment_moderations cm
             WHERE cm.comment_id=c.id AND cm.action='takedown'
           )
         FOR UPDATE OF c,content`,
        [input.targetId]
      )
      if (!target.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })

      result = await client.query(
        `INSERT INTO comment_reports(comment_id,reporter_id,reason,note)
         VALUES($1,$2,$3,$4)
         ON CONFLICT (comment_id,reporter_id) DO NOTHING
         RETURNING comment_id`,
        [input.targetId, auth.user.id, input.reason, input.note || null]
      )
      actionCode = 'COMMENT_REPORT'
    }

    if (result.rows[0]) {
      await writeAuditEntry(event, client, auth.user.id, actionCode, input.targetType, input.targetId)
    }
    return success(event, { reported: true, duplicate: !result.rows[0] })
  })
}

export async function listModerationReports(event: H3Event) {
  const auth = requireAuth(event)
  const permittedKinds = Object.entries(PERMISSION_BY_KIND)
    .filter(([, permission]) => auth.user.isAdmin || auth.permissions.includes(permission))
    .map(([kind]) => kind)
  if (permittedKinds.length === 0) throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })

  const [contentReports, commentReports] = await Promise.all([
    useDatabase().query(
      `SELECT 'content' AS "targetType", c.id AS "targetId", c.kind,
              permission.code AS "permission", r.reason, r.note, r.reporter_id AS "reporterId",
              reporter.display_name AS "reporterName", r.status,
              revision.title, left(revision.body,500) AS excerpt
       FROM content_reports r
       JOIN contents c ON c.id=r.content_id
       JOIN users reporter ON reporter.id=r.reporter_id
       JOIN permissions permission ON permission.code = CASE c.kind
         WHEN 'article' THEN 'ART-11'
         WHEN 'literary' THEN 'SEN-06'
         WHEN 'discussion' THEN 'DSK-04'
         WHEN 'poll' THEN 'VOT-04'
         WHEN 'collaboration' THEN 'BKS-02'
         WHEN 'event' THEN 'EVT-04'
         WHEN 'report' THEN 'LAP-04'
       END
       LEFT JOIN LATERAL (
         SELECT title,body FROM content_revisions
         WHERE content_id=c.id AND state='published'
         ORDER BY revision_no DESC LIMIT 1
       ) revision ON true
       WHERE r.status='pending' AND c.kind=ANY($1::varchar[])
         AND c.status <> 'takedown'
         AND (c.status='published' OR revision.title IS NOT NULL)
       ORDER BY r.content_id,r.reporter_id LIMIT 200`,
      [permittedKinds]
    ),
    useDatabase().query(
      `SELECT 'comment' AS "targetType", comment.id AS "targetId", content.kind,
              permission.code AS "permission", r.reason, r.note, r.reporter_id AS "reporterId",
              reporter.display_name AS "reporterName", r.status,
              NULL::text AS title, left(comment.body,500) AS excerpt
       FROM comment_reports r
       JOIN comments comment ON comment.id=r.comment_id
       JOIN users reporter ON reporter.id=r.reporter_id
       JOIN LATERAL (
         SELECT content_id FROM root_comments WHERE comment_id=comment.id
         UNION ALL
         SELECT parent.content_id
         FROM comment_replies reply
         JOIN root_comments parent ON parent.comment_id=reply.parent_id
         WHERE reply.comment_id=comment.id
       ) placement ON true
       JOIN contents content ON content.id=placement.content_id
       JOIN permissions permission ON permission.code = CASE content.kind
         WHEN 'article' THEN 'ART-11'
         WHEN 'literary' THEN 'SEN-06'
         WHEN 'discussion' THEN 'DSK-04'
         WHEN 'poll' THEN 'VOT-04'
         WHEN 'collaboration' THEN 'BKS-02'
         WHEN 'event' THEN 'EVT-04'
         WHEN 'report' THEN 'LAP-04'
       END
       WHERE r.status='pending' AND content.kind=ANY($1::varchar[])
         AND content.status <> 'takedown'
         AND (content.status='published' OR EXISTS (
           SELECT 1 FROM content_revisions revision
           WHERE revision.content_id=content.id AND revision.state='published'
         ))
       ORDER BY comment.created_at,comment.id LIMIT 200`,
      [permittedKinds]
    )
  ])

  return success(event, [...contentReports.rows, ...commentReports.rows]
    .sort((a, b) => a.targetType.localeCompare(b.targetType) || a.targetId - b.targetId))
}

export async function decideModeration(event: H3Event) {
  const targetType = getRouterParam(event, 'targetType')
  const targetId = Number(getRouterParam(event, 'id'))
  if ((targetType !== 'content' && targetType !== 'comment') || !Number.isInteger(targetId) || targetId <= 0) {
    throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  }
  const auth = requireAuth(event)
  const input = await readValidated(event, moderationDecisionSchema)

  return withTransaction(async (client) => {
    let target: { kind: string; status: string; ownerId: number; title: string | null } | undefined
    if (targetType === 'content') {
      const result = await client.query(
        `SELECT c.kind,c.status,c.owner_id AS "ownerId",
                (SELECT cr.title FROM content_revisions cr
                 WHERE cr.content_id=c.id AND cr.state='published'
                 ORDER BY cr.revision_no DESC LIMIT 1) AS title
         FROM contents c
         WHERE c.id=$1 FOR UPDATE OF c`,
        [targetId]
      )
      target = result.rows[0]
    } else {
      const result = await client.query(
        `SELECT content.kind,content.status,comment.author_id AS "ownerId",
                revision.title
         FROM comments comment
         JOIN LATERAL (
           SELECT content_id FROM root_comments WHERE comment_id=comment.id
           UNION ALL
           SELECT parent.content_id
           FROM comment_replies reply
           JOIN root_comments parent ON parent.comment_id=reply.parent_id
           WHERE reply.comment_id=comment.id
         ) placement ON true
         JOIN contents content ON content.id=placement.content_id
         LEFT JOIN LATERAL (
           SELECT title FROM content_revisions
           WHERE content_id=content.id AND state='published'
           ORDER BY revision_no DESC LIMIT 1
         ) revision ON true
         WHERE comment.id=$1 FOR UPDATE OF comment,content`,
        [targetId]
      )
      target = result.rows[0]
    }
    if (!target) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    assertCanModerate(event, target.kind)
    if (target.status === 'takedown') {
      throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
    }

    const reportTable = targetType === 'content' ? 'content_reports' : 'comment_reports'
    const targetColumn = targetType === 'content' ? 'content_id' : 'comment_id'
    const pending = await client.query(
      `UPDATE ${reportTable} SET status='closed'
       WHERE ${targetColumn}=$1 AND status='pending'
       RETURNING reporter_id`,
      [targetId]
    )
    if (pending.rowCount === 0) throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })

    const reason = input.reason || null
    if (input.action === 'takedown') {
      if (targetType === 'content') {
        await client.query(
          `INSERT INTO content_moderations(content_id,moderator_id,action,reason)
           VALUES($1,$2,'takedown',$3)`,
          [targetId, auth.user.id, reason]
        )
        await client.query("UPDATE contents SET status='takedown' WHERE id=$1", [targetId])
        await client.query(
          `UPDATE comment_reports SET status='closed'
           WHERE status='pending' AND comment_id IN (
             SELECT root.comment_id FROM root_comments root WHERE root.content_id=$1
             UNION
             SELECT reply.comment_id
             FROM comment_replies reply
             JOIN root_comments root ON root.comment_id=reply.parent_id
             WHERE root.content_id=$1
           )`,
          [targetId]
        )
      } else {
        await client.query(
          `INSERT INTO comment_moderations(comment_id,moderator_id,action,reason)
           VALUES($1,$2,'takedown',$3)`,
          [targetId, auth.user.id, reason]
        )
      }

      await client.query(
        `INSERT INTO moderation_notifications(user_id,target_type,target_id,reason)
         VALUES($1,$2,$3,$4)`,
        [target.ownerId, targetType, targetId, reason]
      )
    } else if (targetType === 'content') {
      await client.query(
        `INSERT INTO content_moderations(content_id,moderator_id,action,reason)
         VALUES($1,$2,'dismiss',$3)`,
        [targetId, auth.user.id, reason]
      )
    } else {
      await client.query(
        `INSERT INTO comment_moderations(comment_id,moderator_id,action,reason)
         VALUES($1,$2,'dismiss',$3)`,
        [targetId, auth.user.id, reason]
      )
    }

    await writeAuditEntry(
      event,
      client,
      auth.user.id,
      input.action === 'takedown' ? 'MODERATION_TAKEDOWN' : 'MODERATION_DISMISS',
      targetType,
      targetId
    )
    return success(event, { targetType, targetId, action: input.action })
  })
}
