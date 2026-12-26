export default defineEventHandler((event) => defineApi(event, () => {
  const query = getQuery(event)
  const kind = typeof query.kind === 'string' ? query.kind : 'article'
  const page = typeof query.page === 'string' && /^\d+$/.test(query.page) ? Number(query.page) : 1
  return listPublished(event, kind, page)
}))
