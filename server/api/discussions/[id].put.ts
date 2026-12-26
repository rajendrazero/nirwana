import { updateDiscussion } from '../../services/discussion.service'

export default defineEventHandler((event) => defineApi(event, () => updateDiscussion(event)))
