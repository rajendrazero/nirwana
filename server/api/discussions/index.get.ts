import { listDiscussions } from '../../services/discussion.service'

export default defineEventHandler((event) => defineApi(event, () => listDiscussions(event)))
