import { removeRoleAssignment } from '../../../../../services/permission.service'

export default defineEventHandler((event) => defineApi(event, () => removeRoleAssignment(event)))
