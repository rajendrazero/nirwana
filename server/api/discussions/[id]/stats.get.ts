import { getDiscussionStats } from '../../../services/discussion.service'

export default defineEventHandler((event) => defineApi(event, () => getDiscussionStats(event)))
