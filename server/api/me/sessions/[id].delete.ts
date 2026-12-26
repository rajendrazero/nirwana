export default defineEventHandler((event) => defineApi(event, async () => {
  const auth = requireAuth(event)
  const tokenHash = getRouterParam(event, 'id')
  if (!tokenHash) throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })

  const currentToken = getCookie(event, 'nirwana_session')
  await useDatabase().query(
    'DELETE FROM sessions WHERE token_hash=$1 AND user_id=$2',
    [tokenHash, auth.user.id]
  )
  if (currentToken && hashToken(currentToken) === tokenHash) {
    deleteCookie(event, 'nirwana_session', { path: '/' })
  }
  return success(event, { deleted: true })
}))
