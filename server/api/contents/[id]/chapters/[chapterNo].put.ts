import { updateChapterDraft } from '../../../../services/literary-chapter.service'

export default defineEventHandler((event) => defineApi(event, () => updateChapterDraft(event)))
