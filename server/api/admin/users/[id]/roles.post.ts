import { applyRoleTemplate } from '../../../../services/permission.service'

export default defineEventHandler((event) => defineApi(event, () => applyRoleTemplate(event)))
