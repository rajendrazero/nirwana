import { search } from '../services/search.service'

export default defineEventHandler((event) => defineApi(event, () => search(event)))
