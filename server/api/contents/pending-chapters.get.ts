import { listPendingChapters } from '../../services/literary-chapter.service'

export default defineEventHandler((event) => defineApi(event, () => listPendingChapters(event)))
