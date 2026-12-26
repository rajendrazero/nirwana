import { updateRoleTemplate } from '../../../services/permission.service'

export default defineEventHandler((event) => defineApi(event, () => updateRoleTemplate(event)))
