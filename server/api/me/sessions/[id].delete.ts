import { writeAuditEntry } from '../../../utils/audit'

export default defineEventHandler((event) => defineApi(event, async () => {
  const auth = requireAuth(event)
  const tokenHash = getRouterParam(event, 'id')
  if (!tokenHash) throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })

  const currentToken = getCookie(event, 'nirwana_session')
  await withTransaction(async (client) => {
    const revoked = await client.query(
      'DELETE FROM sessions WHERE token_hash=$1 AND user_id=$2 RETURNING token_hash',
      [tokenHash, auth.user.id]
    )
    if (revoked.rowCount) {
      await writeAuditEntry(event, client, auth.user.id, 'SESSION_REVOKE', 'session', null)
    }
  })
  if (currentToken && hashToken(currentToken) === tokenHash) {
    deleteCookie(event, 'nirwana_session', { path: '/' })
  }
  return success(event, { deleted: true })
}))
