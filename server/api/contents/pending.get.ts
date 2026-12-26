export default defineEventHandler((event) => defineApi(event, async () => {
  requirePermission(event, 'ART-11')

  const result = await useDatabase().query(
    `SELECT c.id, cr.revision_no AS "revisionNo", cr.title, cr.summary,
            u.display_name AS author, cr.submitted_at AS "submittedAt"
       FROM contents c
       JOIN content_revisions cr ON cr.content_id = c.id
       JOIN users u ON u.id = c.owner_id
      WHERE c.kind = 'article' AND cr.state = 'waiting'
      ORDER BY cr.submitted_at ASC`
  )

  return success(event, result.rows)
}))
