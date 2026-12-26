import { updateComment } from '../../services/interaction.service'

export default defineEventHandler((event) => defineApi(event, () => updateComment(event)))
