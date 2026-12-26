import { removeDiscussion } from '../../services/discussion.service'

export default defineEventHandler((event) => defineApi(event, () => removeDiscussion(event)))
