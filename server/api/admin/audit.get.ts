import { listAdminAudit } from '../../services/audit.service'

export default defineEventHandler((event) => defineApi(event, () => listAdminAudit(event)))
