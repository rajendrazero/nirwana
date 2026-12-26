import { createRoleTemplate } from '../../services/permission.service'

export default defineEventHandler((event) => defineApi(event, () => createRoleTemplate(event)))
