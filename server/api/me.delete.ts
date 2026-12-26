export default defineEventHandler((event) => defineApi(event, async () => {
  const auth = requireAuth(event)
  requirePermission(event, 'AKN-02')

  await withTransaction(async (client) => {
    await client.query('DELETE FROM sessions WHERE user_id = $1', [auth.user.id])
    await client.query('DELETE FROM users WHERE id = $1', [auth.user.id])
  })

  deleteCookie(event, 'nirwana_session', { path: '/' })
  return success(event, { deleted: true })
}))
