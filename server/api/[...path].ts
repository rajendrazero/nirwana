export default defineEventHandler((event) => {
  setResponseStatus(event, 404)
  const requestId = getHeader(event, 'x-request-id') || crypto.randomUUID()
  setHeader(event, 'x-request-id', requestId)
  return {
    ok: false,
    error: {
      code: 'NOT_FOUND',
      message: 'Data tidak ditemukan.'
    },
    meta: { requestId }
  }
})
