import { profileSchema } from '../../../shared/schemas/index'
import { writeAuditEntry } from '../../utils/audit'

export default defineEventHandler((event) => defineApi(event, async () => {
  const auth = requireAuth(event)
  requirePermission(event, 'AKN-02')
  const input = await readValidated(event, profileSchema)

  await withTransaction(async (client) => {
    await client.query(
      'UPDATE users SET display_name=$1, bio=$2 WHERE id=$3',
      [input.displayName, input.bio || null, auth.user.id]
    )
    await writeAuditEntry(event, client, auth.user.id, 'PROFILE_UPDATE', 'user', auth.user.id)
  })

  return success(event, { displayName: input.displayName, bio: input.bio || null })
}))
