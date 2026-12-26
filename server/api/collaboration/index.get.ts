export default defineEventHandler((event) => defineApi(event, async () => {
  const result = await useDatabase().query(
    `SELECT c.id, cr.title, cr.summary, cd.collab_type AS "collabType", cd.organizer,
            cd.public_contact AS "publicContact", cd.valid_until AS "validUntil"
       FROM contents c
       JOIN collab_details cd ON cd.content_id = c.id
       JOIN LATERAL (
         SELECT title, summary
         FROM content_revisions
         WHERE content_id=c.id AND state='published'
         ORDER BY revision_no DESC
         LIMIT 1
       ) cr ON true
      WHERE c.kind='collaboration' AND c.status <> 'takedown'
      ORDER BY c.published_at DESC LIMIT 50`
  )
  return success(event, result.rows)
}))
