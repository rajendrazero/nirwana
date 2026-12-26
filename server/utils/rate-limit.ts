import { setResponseHeader, type H3Event } from 'h3'
import type { PoolClient } from 'pg'

type RateWindow = 'minute' | 'day'

export async function consumeRateLimit(
  event: H3Event,
  client: PoolClient,
  userId: number,
  action: 'content' | 'comment',
  window: RateWindow,
  limit: number
) {
  const bucket = `${action}:${userId}`
  await client.query(
    `DELETE FROM rate_limits
     WHERE bucket=$1 AND window_start < now() - interval '1 day'`,
    [bucket]
  )
  const result = await client.query(
    `INSERT INTO rate_limits(bucket,window_start,hits)
     VALUES($1,date_trunc($2,now()),1)
     ON CONFLICT(bucket,window_start)
     DO UPDATE SET hits=rate_limits.hits+1
     RETURNING hits`,
    [bucket, window]
  )
  if (Number(result.rows[0].hits) > limit) {
    setResponseHeader(event, 'Retry-After', window === 'minute' ? 60 : 86400)
    throw createError({ statusCode: 429, statusMessage: 'RATE_LIMITED' })
  }
}
