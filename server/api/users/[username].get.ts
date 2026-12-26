export default defineEventHandler((event) => defineApi(event, async () => {
  const username = getRouterParam(event, 'username')
  if (!username) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })

  const result = await useDatabase().query(
    `SELECT username, display_name AS "displayName", bio, created_at AS "createdAt"
       FROM users
      WHERE lower(username)=lower($1) AND status='active'`,
    [username]
  )
  if (!result.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
  return success(event, result.rows[0])
}))
