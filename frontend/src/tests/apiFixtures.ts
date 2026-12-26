import type { ManagerResource } from '../features/manager/resourceTypes'
import type { SessionUser } from '../services/session'

export const managerSession = {
  user: { id: 7, username: 'manager', role: 'MANAGER' },
} satisfies { user: SessionUser }

/** Функция, создающая собственный ресурс для пользовательских сценариев */
export function resource(fields: Partial<ManagerResource> = {}): ManagerResource {
  return {
    id: 1,
    name: 'Аудитория 101',
    address: '',
    description: '',
    kind: 'UNIVERSITY_ROOM',
    category: 1,
    price: '1200.50',
    capacity: 30,
    manager: managerSession.user.id,
    is_active: true,
    status: 'ACTIVE',
    moderation_status: 'PENDING',
    rejection_reason: '',
    created_at: '2026-12-11T10:00:00Z',
    updated_at: '2026-12-11T10:00:00Z',
    ...fields,
  }
}

export function response(body: unknown, status = 200): Response {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

export function categoryOptions() {
  return response({
    count: 2,
    page: 1,
    page_size: 100,
    results: [
      { id: 1, name: 'Аудитории' },
      { id: 2, name: 'Кафе' },
    ],
  })
}
