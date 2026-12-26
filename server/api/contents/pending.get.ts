import { getReviewableContentKinds } from '../../services/content.service'

export default defineEventHandler((event) => defineApi(event, async () => {
  const auth = requireAuth(event)
  const kinds = getReviewableContentKinds(auth.user.isAdmin, auth.permissions)
  if (!kinds.length) throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
  const result = await useDatabase().query(
    `SELECT c.id,c.kind,cr.revision_no AS "revisionNo",cr.title,cr.summary,
            u.display_name AS author, cr.submitted_at AS "submittedAt"
       FROM contents c
       JOIN content_revisions cr ON cr.content_id = c.id
       JOIN users u ON u.id = c.owner_id
      WHERE c.kind=ANY($1::varchar[]) AND cr.state='waiting'
      ORDER BY cr.submitted_at ASC`,
    [kinds]
  )

  return success(event, result.rows)
}))
