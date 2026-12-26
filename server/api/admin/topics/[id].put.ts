import { updateTopic } from '../../../services/topic.service'

export default defineEventHandler((event) => defineApi(event, () => updateTopic(event)))
