export default defineEventHandler((event) => defineApi(event, () => {
  const contentId = getQuery(event).contentId
  return listComments(event, typeof contentId === 'string' ? Number(contentId) : 0)
}))
