export default defineEventHandler((event) => defineApi(event, async () => {
  const auth = requireAuth(event)
  const result = await useDatabase().query(
    `SELECT s.theme,s.locale,s.font_size AS "fontSize",
            EXISTS(SELECT 1 FROM user_totp t WHERE t.user_id=s.user_id AND t.enabled_at IS NOT NULL) AS "totpEnabled"
       FROM user_settings s WHERE s.user_id=$1`,
    [auth.user.id]
  )
  if (!result.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
  return success(event, result.rows[0])
}))
