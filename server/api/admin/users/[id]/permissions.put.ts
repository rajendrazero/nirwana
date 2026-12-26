import { permissionChangeSchema } from '../../../../../shared/schemas/index'

export default defineEventHandler((event) => defineApi(event, async () => {
  if (!requireAuth(event).user.isAdmin) {
    throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
  }

  const input = await readValidated(event, permissionChangeSchema)
  const targetId = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(targetId) || targetId !== input.userId) {
    throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  }

  await withTransaction(async (client) => {
    await client.query(
      `DELETE FROM user_permissions
       WHERE user_id = $1
         AND code IN (SELECT code FROM permissions WHERE lock_state = 'editable')`,
      [targetId]
    )
    await client.query(
      `INSERT INTO user_permissions(user_id, code)
       SELECT $1, code FROM permissions
       WHERE code = ANY($2::varchar[]) AND lock_state = 'editable'
       ON CONFLICT DO NOTHING`,
      [targetId, input.codes]
    )

    await client.query(
      `INSERT INTO user_permissions(user_id, code)
       SELECT $1, code FROM permissions
       WHERE is_default = true OR lock_state = 'always_on'
       ON CONFLICT DO NOTHING`,
      [targetId]
    )
  })

  return success(event, { userId: targetId, codes: input.codes })
}))
