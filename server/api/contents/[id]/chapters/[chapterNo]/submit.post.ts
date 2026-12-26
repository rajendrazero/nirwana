import { submitChapter } from '../../../../../services/literary-chapter.service'

export default defineEventHandler((event) => defineApi(event, () => submitChapter(event)))
