import type { SessionUser } from '../services/session'

export const managerSession = {
  user: { id: 7, username: 'manager', role: 'MANAGER' },
} satisfies { user: SessionUser }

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
