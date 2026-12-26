export default defineEventHandler((event) => defineApi(event, async () => {
  const kind = typeof getQuery(event).kind === 'string' ? String(getQuery(event).kind) : 'article'
  const result = await useDatabase().query(
    `SELECT t.id, t.name_id AS "nameId", t.name_en AS "nameEn", t.parent_id AS "parentId"
       FROM topics t
       JOIN topic_scopes ts ON ts.topic_id = t.id
      WHERE ts.kind = $1
      ORDER BY t.parent_id NULLS FIRST, t.name_id`,
    [kind]
  )
  return success(event, result.rows)
}))
