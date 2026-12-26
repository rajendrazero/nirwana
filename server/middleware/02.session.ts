import { getCookie } from 'h3'

export default defineEventHandler(async (event) => {
  const token = getCookie(event, 'nirwana_session')
  if (!token) return

  const result = await useDatabase().query(
    `SELECT u.id, u.username, u.display_name, u.is_admin, u.status,
            COALESCE(array_agg(up.code) FILTER (WHERE up.code IS NOT NULL), ARRAY[]::varchar[]) AS permissions
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN user_permissions up ON up.user_id = u.id
      WHERE s.token_hash = $1 AND s.expires_at > now()
      GROUP BY u.id, u.username, u.display_name, u.is_admin, u.status`,
    [hashToken(token)]
  )

  const row = result.rows[0]
  if (!row) return

  event.context.auth = {
    user: {
      id: row.id,
      username: row.username,
      displayName: row.display_name,
      isAdmin: row.is_admin,
      status: row.status
    },
    permissions: row.permissions
  }
})
