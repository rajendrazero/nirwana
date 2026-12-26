import { listManageableTopics } from '../../../services/topic.service'

export default defineEventHandler((event) => defineApi(event, () => listManageableTopics(event)))
