import { deleteTopic } from '../../../services/topic.service'

export default defineEventHandler((event) => defineApi(event, () => deleteTopic(event)))
