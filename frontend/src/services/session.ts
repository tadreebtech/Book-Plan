import { ApiError, apiRequest } from './api'

export interface SessionUser {
  id: number
  username: string
  role: 'CLIENT' | 'MANAGER' | 'ADMIN'
}

interface SessionResponse {
  user: SessionUser | null
}

function readUser(data: SessionResponse): SessionUser | null {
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

export async function currentUser(signal?: AbortSignal) {
  return readUser(await apiRequest<SessionResponse>('/auth/session/', { signal }))
}

export interface Credentials {
  username: string
  password: string
}

export interface Registration extends Credentials {
  email: string
  first_name: string
  last_name: string
  password_confirm: string
}

export async function signIn(fields: Credentials | Registration) {
  const action = 'password_confirm' in fields ? 'register' : 'login'
  const user = readUser(
    await apiRequest<SessionResponse>(`/auth/${action}/`, {
      method: 'POST',
      body: JSON.stringify(fields),
    }),
  )
  if (!user) throw new ApiError(200, 'INVALID_RESPONSE')
  return user
}

export function signOut() {
  return apiRequest<void>('/auth/logout/', { method: 'POST' })
}
