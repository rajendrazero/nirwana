import { listAdminPermissionData } from '../../services/permission.service'

export default defineEventHandler((event) => defineApi(event, () => listAdminPermissionData(event)))
