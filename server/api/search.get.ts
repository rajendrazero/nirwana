export default defineEventHandler((event) => defineApi(event, async () => {
  const query = getQuery(event)
  const q = typeof query.q === 'string' ? query.q.trim() : ''
  if (q.length < 2 || q.length > 100) {
    throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  }
  const kind = typeof query.kind === 'string' ? query.kind : undefined
  const page = typeof query.page === 'string' && /^\d+$/.test(query.page) ? Number(query.page) : 1
  const offset = (Math.max(page, 1) - 1) * 20

  const result = await useDatabase().query(
    `SELECT c.id, c.kind, r.title, r.summary, u.display_name AS author,
            c.published_at AS "publishedAt"
       FROM contents c
       JOIN users u ON u.id=c.owner_id
       JOIN LATERAL (
         SELECT title, summary
         FROM content_revisions
         WHERE content_id=c.id AND state='published'
         ORDER BY revision_no DESC LIMIT 1
       ) r ON true
      WHERE c.status <> 'takedown'
        AND ($1::text IS NULL OR c.kind=$1)
        AND (r.title ILIKE '%' || $2 || '%' OR r.summary ILIKE '%' || $2 || '%')
      ORDER BY c.published_at DESC
      LIMIT 20 OFFSET $3`,
    [kind || null, q, offset]
  )
  return success(event, result.rows)
}))
