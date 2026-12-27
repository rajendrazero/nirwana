import { deleteAccountSchema } from '../../shared/schemas/index'
import { writeAuditEntry } from '../utils/audit'
import { purgePendingUploadDeletions, queueOwnedUploadDeletion } from '../services/upload.service'

export default defineEventHandler((event) => defineApi(event, async () => {
  const auth = requireAuth(event)
  requirePermission(event, 'AKN-02')
  if (auth.user.isAdmin) throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
  const input = await readValidated(event, deleteAccountSchema)

  const user = await useDatabase().query(
    'SELECT password_hash FROM users WHERE id=$1',
    [auth.user.id]
  )
  if (!user.rows[0] || !(await verifyPassword(user.rows[0].password_hash, input.password))) {
    throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
  }
  await withTransaction(async (client) => {
    await writeAuditEntry(event, client, auth.user.id, 'ACCOUNT_DELETE', 'user', null)
    await queueOwnedUploadDeletion(client, auth.user.id)
    const identity = await client.query('SELECT actor_ref FROM actor_identities WHERE user_id=$1', [auth.user.id])
    if (identity.rows[0]) {
      await client.query(
        'INSERT INTO deleted_actors(actor_ref) VALUES($1) ON CONFLICT (actor_ref) DO NOTHING',
        [identity.rows[0].actor_ref]
      )
    }
    await client.query('DELETE FROM sessions WHERE user_id = $1', [auth.user.id])
    await client.query('DELETE FROM users WHERE id = $1', [auth.user.id])
  })

  let uploadsCleanupPending = false
  try {
    await purgePendingUploadDeletions(event)
  } catch (error) {
    console.error('Account deleted but uploaded files still need cleanup', {
      userId: auth.user.id,
      error: error instanceof Error ? error.message : 'UnknownError'
    })
    uploadsCleanupPending = true
  }

  deleteCookie(event, 'nirwana_session', { path: '/' })
  return success(event, { deleted: true, uploadsCleanupPending })
}))
