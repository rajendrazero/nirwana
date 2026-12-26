import { permissionChangeSchema } from '../../../../../shared/schemas/index'
import { updateUserPermissions } from '../../../../../server/services/permission.service'

export default defineEventHandler((event) => defineApi(event, async () => {
  const auth = requireAuth(event)
  if (!auth.user.isAdmin) throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })

  const input = await readValidated(event, permissionChangeSchema)
  const targetId = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(targetId) || targetId !== input.userId) {
    throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  }

  return updateUserPermissions(event, auth.user.id, targetId, input)
}))
