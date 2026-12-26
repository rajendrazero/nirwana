import { deleteAccountSchema } from '../../shared/schemas/index'

export default defineEventHandler((event) => defineApi(event, async () => {
  const auth = requireAuth(event)
  requirePermission(event, 'AKN-02')
  if (auth.user.isAdmin) throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
  const input = await readValidated(event, deleteAccountSchema)

  const user = await useDatabase().query(
    'SELECT username, display_name, password_hash FROM users WHERE id=$1',
    [auth.user.id]
  )
  if (!user.rows[0] || !(await verifyPassword(user.rows[0].password_hash, input.password))) {
    throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
  }
  if (input.confirmation !== user.rows[0].username && input.confirmation !== user.rows[0].display_name) {
    throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  }

  await withTransaction(async (client) => {
    await client.query('DELETE FROM sessions WHERE user_id = $1', [auth.user.id])
    await client.query('DELETE FROM users WHERE id = $1', [auth.user.id])
  })

  deleteCookie(event, 'nirwana_session', { path: '/' })
  return success(event, { deleted: true })
}))
