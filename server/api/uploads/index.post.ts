import { uploadFile } from '../../services/upload.service'

export default defineEventHandler((event) => defineApi(event, async () => {
  const auth = requireAuth(event)
  const upload = await uploadFile(event, auth.user.id)
  return success(event, { id: upload.id, path: upload.path })
}))
