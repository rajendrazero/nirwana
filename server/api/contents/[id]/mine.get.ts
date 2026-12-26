export default defineEventHandler((event) => defineApi(event, async () => {
  const auth = requireAuth(event)
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  }

  const result = await useDatabase().query(
    `SELECT c.id, c.status, cr.revision_no AS "revisionNo", cr.title,
            cr.summary, cr.body, cr.state
       FROM contents c
       JOIN LATERAL (
         SELECT revision_no, title, summary, body, state
         FROM content_revisions
         WHERE content_id = c.id
         ORDER BY revision_no DESC
         LIMIT 1
       ) cr ON true
      WHERE c.id = $1 AND c.owner_id = $2`,
    [id, auth.user.id]
  )

  if (!result.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
  return success(event, result.rows[0])
}))
