import { ApiError, apiRequest } from './api'

export interface SessionUser {
  id: number
  username: string
  role: 'CLIENT' | 'MANAGER' | 'ADMIN'
}

export async function currentUser(signal?: AbortSignal): Promise<SessionUser | null> {
  const data = await apiRequest<{ user: SessionUser | null }>('/auth/session/', { signal })
  const user = data?.user
  if (user === null) return null
  if (
    !user ||
    !Number.isSafeInteger(user.id) ||
    user.id < 1 ||
    typeof user.username !== 'string' ||
    !['CLIENT', 'MANAGER', 'ADMIN'].includes(user.role)
  ) {
    throw new ApiError(200, 'INVALID_RESPONSE')
  }
  return user
}
