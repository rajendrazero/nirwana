import { createHash, randomBytes, randomUUID } from 'node:crypto'
import pg from 'pg'
import { parseDatabaseUrl } from './backup-security.mjs'

export async function writeBackupAudit(connectionString, actionCode, targetId, succeeded = true) {
  if (!['SYSTEM_BACKUP', 'SYSTEM_RESTORE'].includes(actionCode)) {
    throw new Error('Unsupported system audit action')
  }
  if (typeof succeeded !== 'boolean') throw new Error('Audit outcome must be boolean')
  const databaseUrl = parseDatabaseUrl(connectionString, 'Audit database URL')
  const client = new pg.Client({
    connectionString: databaseUrl.toString(),
    connectionTimeoutMillis: 10_000
  })

  await client.connect()
  try {
    await client.query('BEGIN')
    await client.query('SELECT pg_advisory_xact_lock(731042::bigint)')
    await client.query(
      `INSERT INTO actions(code,category) VALUES($1,'system')
       ON CONFLICT (code) DO UPDATE SET category='system'`,
      [actionCode]
    )
    const actorRef = randomUUID()
    const previous = await client.query('SELECT entry_hash FROM audit_chain ORDER BY seq DESC LIMIT 1')
    const chain = await client.query(
      `INSERT INTO audit_chain(entry_hash,prev_hash)
       VALUES($1,$2) RETURNING seq`,
      [randomBytes(32).toString('base64'), previous.rows[0]?.entry_hash || null]
    )
    const entry = await client.query(
      `INSERT INTO audit_entries(seq,at,actor_ref,action_code,target_type,target_id,success)
       VALUES($1,now(),$2,$3,'database',$4,$5) RETURNING at`,
      [chain.rows[0].seq, actorRef, actionCode, targetId, succeeded]
    )
    const timestamp = entry.rows[0].at
    const entryHash = createHash('sha256').update(JSON.stringify({
      previousHash: previous.rows[0]?.entry_hash || null,
      sequence: chain.rows[0].seq,
      timestamp,
      actorRef,
      actionCode,
      targetType: 'database',
      targetId,
      success: succeeded,
      ip: null,
      device: null
    })).digest('hex')

    await client.query('UPDATE audit_chain SET entry_hash=$1 WHERE seq=$2', [
      entryHash,
      chain.rows[0].seq
    ])
    await client.query('INSERT INTO audit_contexts(seq,ip,device) VALUES($1,NULL,NULL)', [
      chain.rows[0].seq
    ])
    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {})
    throw error
  } finally {
    await client.end()
  }
}
