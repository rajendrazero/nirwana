import { getUploadForRequest, serveUpload } from '../../services/upload.service'

export default defineEventHandler(async (event) => {
  const result = await defineApi(event, async () => {
    const auth = requireAuth(event)
    const id = getRouterParam(event, 'id') || ''
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    }
    const upload = await getUploadForRequest(event, id, auth.user.id)
    if (!upload) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    return success(event, upload)
  })

  if (!('data' in result)) return result
  return serveUpload(event, result.data)
})
