export interface ApiMeta {
  requestId: string
}

export type ApiResponse<T = unknown> =
  | { ok: true; data: T; meta: ApiMeta }
  | { ok: false; error: { code: string; message: string }; meta: ApiMeta }
