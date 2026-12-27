import { deleteAccountSchema } from '../../shared/schemas/index'
import { writeAuditEntry } from '../utils/audit'
import {
  completeDeletedActor,
  prepareDeletedActor,
  withDeletedActorLedger
} from '../utils/deleted-actor-ledger.mjs'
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
  const config = useRuntimeConfig(event)
  if (typeof config.tombstoneDatabaseUrl !== 'string' || !config.tombstoneDatabaseUrl) {
    throw createError({ statusCode: 503, statusMessage: 'SERVICE_UNAVAILABLE' })
  }
  let tombstoneLedgerPending = false
  await withDeletedActorLedger(config.tombstoneDatabaseUrl, async (ledgerClient) => {
    const identity = await useDatabase().query(
      `INSERT INTO actor_identities(actor_ref,user_id)
       VALUES(gen_random_uuid(),$1)
       ON CONFLICT (user_id) DO UPDATE SET user_id=EXCLUDED.user_id
       RETURNING actor_ref`,
      [auth.user.id]
    )
    const actorRef = identity.rows[0]?.actor_ref
    if (!actorRef) throw new Error('Unable to prepare account-deletion identity')
    await withTransaction(async (client) => {
      await writeAuditEntry(event, client, auth.user.id, 'ACCOUNT_DELETE', 'user', null)
      await queueOwnedUploadDeletion(client, auth.user.id)
      const currentIdentity = await client.query(
        'SELECT actor_ref FROM actor_identities WHERE user_id=$1',
        [auth.user.id]
      )
      if (currentIdentity.rows[0]?.actor_ref !== actorRef) {
        throw new Error('Account deletion audit identity changed unexpectedly')
      }
      await prepareDeletedActor(ledgerClient, actorRef)
      await client.query(
        'INSERT INTO deleted_actors(actor_ref) VALUES($1) ON CONFLICT (actor_ref) DO NOTHING',
        [actorRef]
      )
      await client.query('DELETE FROM sessions WHERE user_id = $1', [auth.user.id])
      await client.query('DELETE FROM users WHERE id = $1', [auth.user.id])
    })
    try {
      await completeDeletedActor(ledgerClient, actorRef)
    } catch (error) {
      console.error('Account deleted but its external tombstone remains pending', {
        error: error instanceof Error ? error.name : 'UnknownError'
      })
      tombstoneLedgerPending = true
    }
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
  return success(event, { deleted: true, uploadsCleanupPending, tombstoneLedgerPending })
}))
