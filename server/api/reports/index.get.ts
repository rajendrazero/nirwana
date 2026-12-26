export default defineEventHandler((event) => defineApi(event, async () => {
  const result = await useDatabase().query(
    `SELECT c.id, cr.title, cr.summary, rd.event_id AS "eventId", rd.activity_date AS "activityDate"
       FROM contents c
       JOIN report_details rd ON rd.content_id=c.id
       JOIN LATERAL (
         SELECT title, summary
         FROM content_revisions
         WHERE content_id=c.id AND state='published'
         ORDER BY revision_no DESC
         LIMIT 1
       ) cr ON true
      WHERE c.kind='report' AND c.status <> 'takedown'
      ORDER BY rd.activity_date DESC LIMIT 50`
  )
  return success(event, result.rows)
}))
