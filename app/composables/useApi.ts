import type { ApiResponse } from '../../../shared/types/api'

export function useApi() {
  return async function request<T>(url: string, options: {
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
    body?: Record<string, unknown>
  } = {}) {
    return await $fetch<ApiResponse<T>>(url, {
      ...options,
      ignoreResponseError: true
    })
  }
}
