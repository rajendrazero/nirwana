import type { ApiResponse } from '../../../shared/types/api'

export interface Me {
  id: number
  username: string
  displayName: string
  isAdmin: boolean
  status: string
  permissions: string[]
}

export function useAuth() {
  const me = useState<Me | null>('me', () => null)
  const api = useApi()

  async function refresh() {
    const response = await api<Me>('/api/auth/me')
    me.value = response.ok ? response.data : null
  }

  const can = (code: string) => !!me.value && (me.value.isAdmin || me.value.permissions.includes(code))

  return { me, refresh, can }
}
