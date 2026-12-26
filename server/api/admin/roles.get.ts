import { listRoleTemplates } from '../../services/permission.service'

export default defineEventHandler((event) => defineApi(event, () => listRoleTemplates(event)))
