import type { H3Event } from 'h3'
import { randomBytes } from 'node:crypto'
import { addressSchema } from '../../shared/schemas/index'

export async function saveAddress(event: H3Event) {
  const auth = requireAuth(event)
  const input = await readValidated(event, addressSchema)

  const user = await useDatabase().query(
    'SELECT password_hash FROM users WHERE id = $1',
    [auth.user.id]
  )
  if (!user.rows[0] || !(await verifyPassword(user.rows[0].password_hash, input.password))) {
    throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
  }

  const region = await useDatabase().query('SELECT code FROM regions WHERE code = $1', [input.regionCode])
  if (!region.rows[0]) throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })

  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO memberships(user_id, consent_version)
       SELECT $1,1
       WHERE NOT EXISTS (
         SELECT 1 FROM memberships
         WHERE user_id=$1 AND withdrawn_at IS NULL
       )`,
      [auth.user.id]
    )

    await client.query(
      `INSERT INTO addresses(user_id, region_code, postal_code, street_enc, rt_enc, rw_enc, landmark_enc, lat_enc, lng_enc)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (user_id) DO UPDATE SET
         region_code=$2, postal_code=$3, street_enc=$4, rt_enc=$5, rw_enc=$6,
         landmark_enc=$7, lat_enc=$8, lng_enc=$9, updated_at=now()`,
      [
        auth.user.id,
        input.regionCode,
        input.postalCode,
        encryptSensitive(input.street).toString('base64'),
        input.rt ? encryptSensitive(input.rt).toString('base64') : null,
        input.rw ? encryptSensitive(input.rw).toString('base64') : null,
        input.landmark ? encryptSensitive(input.landmark).toString('base64') : null,
        encryptSensitive(String(input.lat)).toString('base64'),
        encryptSensitive(String(input.lng)).toString('base64')
      ]
    )
  })

  return success(event, { member: true })
}

export async function withdrawMembership(event: H3Event) {
  const auth = requireAuth(event)

  await withTransaction(async (client) => {
    await client.query(
      `UPDATE memberships
       SET withdrawn_at = COALESCE(withdrawn_at, now())
       WHERE user_id = $1`,
      [auth.user.id]
    )
    await client.query('DELETE FROM addresses WHERE user_id = $1', [auth.user.id])
  })

  return success(event, { member: false })
}

export async function listMembers(event: H3Event) {
  if (!requireAuth(event).user.isAdmin) {
    throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
  }

  const result = await useDatabase().query(
    `SELECT u.id, u.username, u.display_name, r.name AS region_name,
            a.postal_code, a.updated_at
       FROM memberships m
       JOIN users u ON u.id = m.user_id
       LEFT JOIN addresses a ON a.user_id = u.id
       LEFT JOIN regions r ON r.code = a.region_code
      WHERE m.withdrawn_at IS NULL
      ORDER BY m.consented_at DESC`
  )

  return success(event, result.rows)
}

export async function openMemberAddress(event: H3Event) {
  const auth = requireAuth(event)
  if (!auth.user.isAdmin) throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })

  const userId = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(userId) || userId <= 0) {
    throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  }

  return withTransaction(async (client) => {
    const address = await client.query(
      `SELECT region_code, postal_code, street_enc, rt_enc, rw_enc,
              landmark_enc, lat_enc, lng_enc, updated_at
         FROM addresses WHERE user_id = $1`,
      [userId]
    )
    if (!address.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })

    const prev = await client.query('SELECT entry_hash FROM audit_chain ORDER BY seq DESC LIMIT 1')
    const chain = await client.query(
      `INSERT INTO audit_chain(entry_hash, prev_hash)
       VALUES($1,$2) RETURNING seq`,
      [randomBytes(32).toString('base64'), prev.rows[0]?.entry_hash || null]
    )
    await client.query(
      `INSERT INTO audit_entries(seq, at, actor_ref, action_code, target_type, target_id, success)
       VALUES($1,now(),$2,'ADDRESS_OPEN','address',$3,true)`,
      [chain.rows[0].seq, newActorRef(), String(userId)]
    )

    const row = address.rows[0]
    const decode = (value: string | null) => value ? decryptSensitive(Buffer.from(value, 'base64')) : null

    return success(event, {
      regionCode: row.region_code,
      postalCode: row.postal_code,
      street: decode(row.street_enc),
      rt: decode(row.rt_enc),
      rw: decode(row.rw_enc),
      landmark: decode(row.landmark_enc),
      lat: Number(decode(row.lat_enc)),
      lng: Number(decode(row.lng_enc)),
      updatedAt: row.updated_at
    })
  })
}
