export default defineEventHandler((event) => defineApi(event, async () => {
  const parentCode = getQuery(event).parentCode
  const result = await useDatabase().query(
    `SELECT code, name, parent_code AS "parentCode"
       FROM regions
      WHERE ($1::text IS NULL AND parent_code IS NULL)
         OR parent_code = $1
      ORDER BY name
      LIMIT 1000`,
    [typeof parentCode === 'string' ? parentCode : null]
  )
  return success(event, result.rows)
}))
