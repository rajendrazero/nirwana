export default defineEventHandler((event) => defineApi(event, async () => {
  const result = await useDatabase().query(
    `SELECT c.id, cr.title AS question, pd.description, pd.ends_at AS "endsAt",
            u.display_name AS author
       FROM contents c
       JOIN poll_details pd ON pd.content_id = c.id
       JOIN users u ON u.id = c.owner_id
       JOIN LATERAL (
         SELECT title, summary FROM content_revisions
         WHERE content_id = c.id AND state = 'published'
         ORDER BY revision_no DESC LIMIT 1
       ) cr ON true
      WHERE c.kind = 'poll' AND c.status <> 'takedown'
      ORDER BY c.published_at DESC LIMIT 50`
  )
  return success(event, result.rows)
}))
