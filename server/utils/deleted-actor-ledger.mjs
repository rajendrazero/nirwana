import pg from 'pg'

const DELETION_LOCK_ID = 731043

export async function withDeletedActorLedger(connectionString, operation) {
  if (!connectionString) throw new Error('NUXT_TOMBSTONE_DATABASE_URL is required')
  const client = new pg.Client({
    connectionString,
    connectionTimeoutMillis: 10_000
  })
  try {
    await client.connect()
    await client.query("SET lock_timeout='30s'")
    await client.query('SELECT pg_advisory_lock($1::bigint)', [DELETION_LOCK_ID])
    await client.query('RESET lock_timeout')
    await client.query(
      'SELECT actor_ref,state,deleted_at,updated_at FROM deleted_actors LIMIT 0'
    )
  } catch (error) {
    console.error('External account-deletion ledger is unavailable', {
      error: error instanceof Error ? error.name : 'UnknownError'
    })
    await client.end().catch((endError) => {
      console.error('Unable to close external account-deletion ledger connection', {
        error: endError instanceof Error ? endError.name : 'UnknownError'
      })
    })
    const unavailable = new Error('External account-deletion ledger is unavailable', { cause: error })
    unavailable.statusCode = 503
    throw unavailable
  }
  try {
    return await operation(client)
  } finally {
    await client.end()
  }
}

export async function prepareDeletedActor(client, actorRef) {
  await client.query(
    `INSERT INTO deleted_actors(actor_ref,state)
     VALUES($1,'pending')
     ON CONFLICT (actor_ref) DO UPDATE
       SET state='pending',deleted_at=now(),updated_at=now()
       WHERE deleted_actors.state='cancelled'`,
    [actorRef]
  )
  const result = await client.query(
    'SELECT state FROM deleted_actors WHERE actor_ref=$1',
    [actorRef]
  )
  if (!['pending', 'completed'].includes(result.rows[0]?.state)) {
    throw new Error('Unable to prepare account-deletion tombstone')
  }
}

export async function completeDeletedActor(client, actorRef) {
  const result = await client.query(
    `UPDATE deleted_actors SET state='completed',updated_at=now()
     WHERE actor_ref=$1 AND state='pending'`,
    [actorRef]
  )
  if (result.rowCount === 1) return
  const existing = await client.query(
    'SELECT state FROM deleted_actors WHERE actor_ref=$1',
    [actorRef]
  )
  if (existing.rows[0]?.state !== 'completed') {
    throw new Error('Unable to complete account-deletion tombstone')
  }
}

export async function cancelDeletedActor(client, actorRef) {
  await client.query(
    `UPDATE deleted_actors SET state='cancelled',updated_at=now()
     WHERE actor_ref=$1 AND state='pending'`,
    [actorRef]
  )
}

export async function getDeletedActorTombstones(client) {
  const result = await client.query(
    `SELECT actor_ref,deleted_at,state FROM deleted_actors
     WHERE state <> 'cancelled'
     ORDER BY deleted_at,actor_ref`
  )
  const pendingCount = result.rows.filter((row) => row.state === 'pending').length
  if (pendingCount) {
    throw new Error(`Restore is blocked by ${pendingCount} unresolved deletion tombstone(s)`)
  }
  return result.rows
}

export async function syncDeletedActorTombstones(sourceClient, ledgerClient) {
  const result = await sourceClient.query(
    'SELECT actor_ref,deleted_at FROM deleted_actors ORDER BY deleted_at'
  )
  let synced = 0
  for (let offset = 0; offset < result.rows.length; offset += 500) {
    const batch = result.rows.slice(offset, offset + 500)
    const write = await ledgerClient.query(
      `INSERT INTO deleted_actors(actor_ref,deleted_at,state)
       SELECT actor_ref,deleted_at,'completed'
       FROM unnest($1::uuid[],$2::timestamptz[]) AS tombstone(actor_ref,deleted_at)
       ON CONFLICT (actor_ref) DO UPDATE
         SET deleted_at=LEAST(deleted_actors.deleted_at,EXCLUDED.deleted_at),
             state='completed',updated_at=now()
         WHERE deleted_actors.state <> 'completed'
            OR deleted_actors.deleted_at > EXCLUDED.deleted_at`,
      [batch.map((tombstone) => tombstone.actor_ref), batch.map((tombstone) => tombstone.deleted_at)]
    )
    synced += write.rowCount
  }
  return synced
}

export async function replayDeletedActorTombstones(client, tombstones) {
  if (!tombstones.length) return 0
  const actorRefs = tombstones.map((tombstone) => tombstone.actor_ref)
  const deletedAt = tombstones.map((tombstone) => tombstone.deleted_at)
  await client.query('BEGIN')
  try {
    await client.query(
      `INSERT INTO deleted_actors(actor_ref,deleted_at)
       SELECT actor_ref,deleted_at
       FROM unnest($1::uuid[],$2::timestamptz[]) AS tombstone(actor_ref,deleted_at)
       ON CONFLICT (actor_ref) DO UPDATE
         SET deleted_at=LEAST(deleted_actors.deleted_at,EXCLUDED.deleted_at)`,
      [actorRefs, deletedAt]
    )
    await client.query(
      `INSERT INTO upload_deletions(path,storage_provider)
       SELECT f.path,f.storage_provider
       FROM files f
       JOIN actor_identities identity ON identity.user_id=f.owner_id
       WHERE identity.actor_ref=ANY($1::uuid[])
       ON CONFLICT (path) DO NOTHING`,
      [actorRefs]
    )
    const deleted = await client.query(
      `DELETE FROM users
       WHERE id IN (
         SELECT user_id FROM actor_identities
         WHERE actor_ref=ANY($1::uuid[]) AND user_id IS NOT NULL
       )`,
      [actorRefs]
    )
    await client.query('COMMIT')
    return deleted.rowCount
  } catch (error) {
    try {
      await client.query('ROLLBACK')
    } catch (rollbackError) {
      throw new AggregateError(
        [error, rollbackError],
        'Tombstone replay failed and its transaction could not be rolled back'
      )
    }
    throw error
  }
}
