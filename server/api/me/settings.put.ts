import { settingsSchema } from '../../../shared/schemas/index'
import { writeAuditEntry } from '../../utils/audit'

export default defineEventHandler((event) => defineApi(event, async () => {
  const auth = requireAuth(event)
  requirePermission(event, 'AKN-02')
  const input = await readValidated(event, settingsSchema)

  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO user_settings(user_id, theme, locale, font_size)
       VALUES($1,$2,$3,$4)
       ON CONFLICT (user_id) DO UPDATE SET theme=$2, locale=$3, font_size=$4`,
      [auth.user.id, input.theme, input.locale, input.fontSize]
    )
    await writeAuditEntry(event, client, auth.user.id, 'SETTING_CHANGE', 'settings', auth.user.id)
  })

  return success(event, input)
}))
