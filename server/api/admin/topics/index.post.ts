import { createTopic } from '../../../services/topic.service'

export default defineEventHandler((event) => defineApi(event, () => createTopic(event)))
