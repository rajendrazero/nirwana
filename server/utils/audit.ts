import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { getHeader, type H3Event } from 'h3'
import type { PoolClient } from 'pg'

export async function writeAuditEntry(
  event: H3Event,
  client: PoolClient,
  userId: number | null,
  actionCode: string,
  targetType: string,
  targetId: number | string | null,
  succeeded = true
) {
  await client.query('SELECT pg_advisory_xact_lock(731042::bigint)')
  let actorRef: string
  if (userId === null) {
    actorRef = randomUUID()
  } else {
    const identity = await client.query('SELECT actor_ref FROM actor_identities WHERE user_id=$1', [userId])
    actorRef = identity.rows[0]?.actor_ref || randomUUID()
    if (!identity.rows[0]) {
      await client.query(
        'INSERT INTO actor_identities(actor_ref,user_id) VALUES($1,$2)',
        [actorRef, userId]
      )
    }
  }

  const previous = await client.query('SELECT entry_hash FROM audit_chain ORDER BY seq DESC LIMIT 1')
  const chain = await client.query(
    `INSERT INTO audit_chain(entry_hash,prev_hash)
     VALUES($1,$2) RETURNING seq`,
    [randomBytes(32).toString('base64'), previous.rows[0]?.entry_hash || null]
  )
  const entry = await client.query(
    `INSERT INTO audit_entries(seq,at,actor_ref,action_code,target_type,target_id,success)
     VALUES($1,now(),$2,$3,$4,$5,$6) RETURNING at`,
    [chain.rows[0].seq, actorRef, actionCode, targetType, targetId === null ? null : String(targetId), succeeded]
  )
  const ip = event.node.req.socket.remoteAddress || null
  const device = getHeader(event, 'user-agent') || null
  const entryHash = createHash('sha256').update(JSON.stringify({
    previousHash: previous.rows[0]?.entry_hash || null,
    sequence: chain.rows[0].seq,
    timestamp: entry.rows[0].at,
    actorRef,
    actionCode,
    targetType,
    targetId: targetId === null ? null : String(targetId),
    success: succeeded,
    ip,
    device
  })).digest('hex')

  await client.query('UPDATE audit_chain SET entry_hash=$1 WHERE seq=$2', [entryHash, chain.rows[0].seq])
  await client.query(
    'INSERT INTO audit_contexts(seq,ip,device) VALUES($1,$2,$3)',
    [chain.rows[0].seq, ip, device]
  )
}
