import type { H3Event } from 'h3'

export interface AuthContext {
  user: {
    id: number
    username: string
    displayName: string
    isAdmin: boolean
    status: string
  }
  permissions: string[]
}

export function getAuth(event: H3Event) {
  return event.context.auth as AuthContext | undefined
}

export function requireAuth(event: H3Event) {
  const auth = getAuth(event)
  if (!auth) throw createError({ statusCode: 401, statusMessage: 'UNAUTHORIZED' })
  return auth
}

export function requirePermission(event: H3Event, code: string) {
  const auth = requireAuth(event)
  if (!auth.user.isAdmin && !auth.permissions.includes(code)) {
    throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
  }
  return auth
}
