import type { H3Event } from 'h3'
import { createError, getRequestURL, setResponseStatus } from 'h3'
import { ZodError, type ZodType } from 'zod'

export interface ApiError {
  code: string
  message: string
  status: number
}

export const API_ERRORS = {
  UNAUTHORIZED: { code: 'UNAUTHORIZED', message: 'Masuk diperlukan.', status: 401 },
  FORBIDDEN: { code: 'FORBIDDEN', message: 'Anda tidak memiliki akses.', status: 403 },
  NOT_FOUND: { code: 'NOT_FOUND', message: 'Data tidak ditemukan.', status: 404 },
  CONFLICT: { code: 'CONFLICT', message: 'Data bertentangan.', status: 409 },
  INTERNAL: { code: 'INTERNAL_ERROR', message: 'Terjadi gangguan pada server.', status: 500 },
  SERVICE_UNAVAILABLE: { code: 'SERVICE_UNAVAILABLE', message: 'Layanan sementara tidak tersedia.', status: 503 },
  VALIDATION: { code: 'VALIDATION', message: 'Masukan tidak valid.', status: 422 }
} as const

export function requestId(event: H3Event) {
  const existing = getHeader(event, 'x-request-id')
  return existing || crypto.randomUUID()
}

export function fail(event: H3Event, error: ApiError, details?: unknown) {
  setResponseStatus(event, error.status)
  setHeader(event, 'x-request-id', requestId(event))
  return {
    ok: false,
    error: { code: error.code, message: error.message, ...(details ? { details } : {}) },
    meta: { requestId: requestId(event) }
  }
}

export function success<T>(event: H3Event, data: T) {
  setHeader(event, 'x-request-id', requestId(event))
  return { ok: true, data, meta: { requestId: requestId(event) } }
}

export function defineApi<T>(event: H3Event, work: () => Promise<T>) {
  return work().catch((error: unknown) => {
    if (error instanceof ZodError) {
      return fail(event, API_ERRORS.VALIDATION, error.issues)
    }
    const statusError = error as { statusCode?: number; statusMessage?: string }
    if (statusError.statusCode === 401) return fail(event, API_ERRORS.UNAUTHORIZED)
    if (statusError.statusCode === 403) return fail(event, API_ERRORS.FORBIDDEN)
    if (statusError.statusCode === 404) return fail(event, API_ERRORS.NOT_FOUND)
    if (statusError.statusCode === 422) return fail(event, API_ERRORS.VALIDATION)
    if (statusError.statusCode === 409) return fail(event, API_ERRORS.CONFLICT)
    if (statusError.statusCode === 503) return fail(event, API_ERRORS.SERVICE_UNAVAILABLE)
    return fail(event, API_ERRORS.INTERNAL)
  })
}

export async function readValidated<T>(event: H3Event, schema: ZodType<T>) {
  const body = await readBody(event)
  const result = await schema.safeParseAsync(body)
  if (!result.success) throw result.error
  return result.data
}
