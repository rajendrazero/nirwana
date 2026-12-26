import { deleteRoleTemplate } from '../../../services/permission.service'

export default defineEventHandler((event) => defineApi(event, () => deleteRoleTemplate(event)))
