import type { H3Event } from 'h3'
import { auditFilterSchema } from '../../shared/schemas/index'

const EXPORT_LIMIT = 5000
const PAGE_SIZE = 50

export async function listAdminAudit(event: H3Event) {
  if (!requireAuth(event).user.isAdmin) throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
  const parsed = auditFilterSchema.safeParse(getQuery(event))
  if (!parsed.success) throw parsed.error

  const { from, to, actor, category, result, page, export: exporting } = parsed.data
  const successFilter = result === 'success' ? true : result === 'denied' ? false : null
  const filtered = `
    SELECT e.seq,e.at,e.actor_ref,e.action_code,
           CASE a.category
             WHEN 'auth' THEN 'account'
             WHEN 'account' THEN 'account'
             WHEN 'privacy' THEN 'account'
             WHEN 'admin' THEN 'permission'
             WHEN 'content' THEN 'content'
             WHEN 'interaction' THEN 'interaction'
             WHEN 'moderation' THEN 'interaction'
             ELSE 'system'
           END AS category,
           e.target_type,e.target_id,e.success,
           identity_user.username AS actor_username,
           identity_user.display_name AS actor_display_name,
           context.ip::text AS ip,context.device
      FROM audit_entries e
      JOIN actions a ON a.code=e.action_code
      LEFT JOIN actor_identities identity ON identity.actor_ref=e.actor_ref
      LEFT JOIN users identity_user ON identity_user.id=identity.user_id
      LEFT JOIN audit_contexts context ON context.seq=e.seq
     WHERE ($1::date IS NULL OR e.at >= $1::date)
       AND ($2::date IS NULL OR e.at < ($2::date + interval '1 day'))
       AND ($3::text IS NULL OR identity_user.username ILIKE '%' || $3 || '%'
            OR identity_user.display_name ILIKE '%' || $3 || '%'
            OR e.actor_ref::text=$3)
       AND ($4::text IS NULL OR
         CASE a.category
           WHEN 'auth' THEN 'account'
           WHEN 'account' THEN 'account'
           WHEN 'privacy' THEN 'account'
           WHEN 'admin' THEN 'permission'
           WHEN 'content' THEN 'content'
           WHEN 'interaction' THEN 'interaction'
           WHEN 'moderation' THEN 'interaction'
           ELSE 'system'
         END=$4)
       AND ($5::boolean IS NULL OR e.success=$5)`
  const parameters = [from || null, to || null, actor || null, category || null, successFilter]
  const database = useDatabase()
  const totalResult = await database.query(`SELECT count(*)::int AS total FROM (${filtered}) audit`, parameters)
  const total = totalResult.rows[0].total as number
  const limit = exporting === 'true' ? EXPORT_LIMIT : PAGE_SIZE
  const offset = exporting === 'true' ? 0 : (page - 1) * PAGE_SIZE
  const rows = await database.query(
    `SELECT seq,at,actor_ref AS "actorRef",actor_username AS "actorUsername",
            actor_display_name AS "actorDisplayName",action_code AS "actionCode",category,
            target_type AS "targetType",target_id AS "targetId",success,ip,device
       FROM (${filtered}) audit
      ORDER BY at DESC,seq DESC
      LIMIT $6 OFFSET $7`,
    [...parameters, limit, offset]
  )

  const alerts = await database.query(
    `SELECT context.ip::text AS ip,count(*)::int AS failures,
            min(entry.at) AS "firstFailure",max(entry.at) AS "lastFailure"
       FROM audit_entries entry
       JOIN audit_contexts context ON context.seq=entry.seq
      WHERE entry.action_code='AUTH_LOGIN' AND entry.success=false
        AND entry.at >= now()-interval '15 minutes' AND context.ip IS NOT NULL
      GROUP BY context.ip
     HAVING count(*) >= 5
      ORDER BY failures DESC, "lastFailure" DESC
      LIMIT 20`
  )

  return success(event, {
    rows: rows.rows,
    total,
    page: exporting === 'true' ? 1 : page,
    pageSize: limit,
    truncated: exporting === 'true' && total > EXPORT_LIMIT,
    alerts: alerts.rows
  })
}
