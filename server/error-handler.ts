export default defineNitroErrorHandler((error, event) => {
  if (!event.path.startsWith('/api/')) return

  const status = error.statusCode || 500
  const requestId = getHeader(event, 'x-request-id') || crypto.randomUUID()
  setHeader(event, 'x-request-id', requestId)
  setResponseStatus(event, status)

  return {
    ok: false,
    error: {
      code: status === 404 ? 'NOT_FOUND' : status === 422 ? 'VALIDATION' : status === 409 ? 'CONFLICT' : status === 403 ? 'FORBIDDEN' : status === 503 ? 'SERVICE_UNAVAILABLE' : 'INTERNAL_ERROR',
      message: status === 404 ? 'Data tidak ditemukan.' : 'Permintaan tidak dapat diproses.'
    },
    meta: { requestId }
  }
})
