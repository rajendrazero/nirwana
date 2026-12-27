import pg from 'pg'
import { parseDatabaseUrl, readEnvFile } from './backup-security.mjs'
import {
  cancelDeletedActor,
  completeDeletedActor,
  syncDeletedActorTombstones,
  withDeletedActorLedger
} from '../server/utils/deleted-actor-ledger.mjs'

try {
  const env = await readEnvFile()
  const primaryValue = process.env.NUXT_DATABASE_URL || env.NUXT_DATABASE_URL
  const ledgerValue = process.env.NUXT_TOMBSTONE_DATABASE_URL || env.NUXT_TOMBSTONE_DATABASE_URL
  if (!primaryValue) throw new Error('NUXT_DATABASE_URL is required to reconcile pending tombstones')
  if (!ledgerValue) throw new Error('NUXT_TOMBSTONE_DATABASE_URL is required to reconcile pending tombstones')

  const primaryUrl = parseDatabaseUrl(primaryValue, 'NUXT_DATABASE_URL')
  const client = new pg.Client({
    connectionString: primaryUrl.toString(),
    connectionTimeoutMillis: 10_000
  })
  await client.connect()
  try {
    const reconciled = await withDeletedActorLedger(ledgerValue, async (ledgerClient) => {
      const synced = await syncDeletedActorTombstones(client, ledgerClient)
      const pending = await ledgerClient.query(
        `SELECT actor_ref FROM deleted_actors WHERE state='pending' ORDER BY deleted_at`
      )
      if (!pending.rowCount) return { synced, completed: 0, cancelled: 0, unresolved: 0 }

      const actorRefs = pending.rows.map((row) => row.actor_ref)
      const deleted = await client.query(
        'SELECT actor_ref FROM deleted_actors WHERE actor_ref=ANY($1::uuid[])',
        [actorRefs]
      )
      const active = await client.query(
        `SELECT actor_ref FROM actor_identities
         WHERE actor_ref=ANY($1::uuid[]) AND user_id IS NOT NULL`,
        [actorRefs]
      )
      const deletedRefs = new Set(deleted.rows.map((row) => row.actor_ref))
      const activeRefs = new Set(active.rows.map((row) => row.actor_ref))
      let completed = 0
      let cancelled = 0
      let unresolved = 0

      for (const actorRef of actorRefs) {
        if (deletedRefs.has(actorRef)) {
          await completeDeletedActor(ledgerClient, actorRef)
          completed += 1
        } else if (activeRefs.has(actorRef)) {
          await cancelDeletedActor(ledgerClient, actorRef)
          cancelled += 1
        } else {
          unresolved += 1
        }
      }
      return { synced, completed, cancelled, unresolved }
    })
    if (reconciled.unresolved) {
      throw new Error(
        `${reconciled.unresolved} pending tombstone(s) need manual review; no uncertain entries were changed`
      )
    }
    console.log(
      `Deletion tombstones synced from primary: ${reconciled.synced}; pending reconciled: ` +
      `${reconciled.completed} completed, ${reconciled.cancelled} cancelled`
    )
  } finally {
    await client.end()
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Tombstone reconciliation failed')
  process.exitCode = 1
}
