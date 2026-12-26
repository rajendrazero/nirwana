import { listPublicTopics } from '../../services/topic.service'

export default defineEventHandler((event) => defineApi(event, () => listPublicTopics(event)))
