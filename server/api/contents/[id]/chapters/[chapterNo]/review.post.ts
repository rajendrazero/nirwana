import { reviewChapter } from '../../../../../services/literary-chapter.service'

export default defineEventHandler((event) => defineApi(event, () => reviewChapter(event)))
