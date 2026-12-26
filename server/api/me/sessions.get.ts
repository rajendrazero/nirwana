export default defineEventHandler((event) => defineApi(event, async () => {
  const auth = requireAuth(event)
  const currentToken = getCookie(event, 'nirwana_session')
  const result = await useDatabase().query(
    `SELECT token_hash, device, created_at AS "createdAt", expires_at AS "expiresAt"
       FROM sessions
      WHERE user_id=$1 AND expires_at > now()
      ORDER BY created_at DESC`,
    [auth.user.id]
  )

  return success(event, result.rows.map((row: { token_hash: string; device: string | null; createdAt: string; expiresAt: string }) => ({
    id: row.token_hash,
    device: row.device,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    current: currentToken ? row.token_hash === hashToken(currentToken) : false
  })))
}))
