export default defineEventHandler((event) => defineApi(event, async () => {
  const result = await useDatabase().query(
    `SELECT c.id, cr.title, cr.summary, ed.starts_at AS "startsAt", ed.ends_at AS "endsAt",
            ed.mode, ed.location, ed.online_url AS "onlineUrl"
       FROM contents c
       JOIN event_details ed ON ed.content_id=c.id
       JOIN LATERAL (
         SELECT title, summary
         FROM content_revisions
         WHERE content_id=c.id AND state='published'
         ORDER BY revision_no DESC
         LIMIT 1
       ) cr ON true
      WHERE c.kind='event' AND c.status <> 'takedown'
      ORDER BY ed.starts_at ASC LIMIT 50`
  )
  return success(event, result.rows)
}))
