import { createChapter } from '../../../../services/literary-chapter.service'

export default defineEventHandler((event) => defineApi(event, () => createChapter(event)))
