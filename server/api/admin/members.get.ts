export default defineEventHandler((event) => defineApi(event, async () => {
  if (!requireAuth(event).user.isAdmin) {
    throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
  }

  const result = await useDatabase().query(
    `SELECT id, username, display_name, email, status, is_admin, created_at
       FROM users
      ORDER BY created_at DESC
      LIMIT 200`
  )

  return success(event, result.rows)
}))
