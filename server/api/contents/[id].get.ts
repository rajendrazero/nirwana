export default defineEventHandler((event) => defineApi(event, async () => {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  }

  const result = await useDatabase().query(
    `SELECT c.id, c.kind, r.title, r.summary, r.body,
            u.display_name AS author, c.published_at AS "publishedAt"
       FROM contents c
       JOIN users u ON u.id = c.owner_id
       JOIN LATERAL (
         SELECT cr.title, cr.summary, cr.body
         FROM content_revisions cr
         WHERE cr.content_id = c.id AND cr.state = 'published'
         ORDER BY cr.revision_no DESC
         LIMIT 1
       ) r ON true
      WHERE c.id = $1 AND c.kind = 'article' AND c.status = 'published'`,
    [id]
  )

  if (!result.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
  return success(event, result.rows[0])
}))
