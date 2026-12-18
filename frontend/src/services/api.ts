export type ApiDetails = Record<string, unknown>

/** Класс, представляющий контролируемую ошибку запроса к серверу */
export class ApiError extends Error {
  /** Метод, сохраняющий HTTP-статус, код и ошибки полей */
  constructor(
    public readonly status: number,
    public readonly code: string,
    public readonly details: ApiDetails = {},
  ) {
    super(code)
    this.name = 'ApiError'
  }
}

export interface ApiPage<T> {
  count: number
  page: number
  page_size: number
  results: T[]
}

/** Функция, получающая CSRF-токен существующей сессии из cookie */
function csrfToken(): string | undefined {
  const cookie = document.cookie.split('; ').find((part) => part.startsWith('csrftoken='))
  return cookie ? decodeURIComponent(cookie.slice('csrftoken='.length)) : undefined
}

/** Функция, выполняющая запрос в текущей сессии и обрабатывающая общий формат ошибок */
export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers)
  headers.set('Accept', 'application/json')
  if (options.body) headers.set('Content-Type', 'application/json')
  const method = options.method ?? 'GET'
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const token = csrfToken()
    if (token) headers.set('X-CSRFToken', token)
  }
  const response = await fetch(`/api/v1${path}`, {
    ...options,
    headers,
    credentials: 'same-origin',
  })
  if (response.status === 204) return undefined as T
  const data: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const error = data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
    throw new ApiError(
      response.status,
      typeof error.code === 'string' ? error.code : 'REQUEST_FAILED',
      error.details && typeof error.details === 'object' && !Array.isArray(error.details)
        ? (error.details as ApiDetails)
        : {},
    )
  }
  if (data === null) throw new ApiError(response.status, 'INVALID_RESPONSE')
  return data as T
}

/** Функция, читающая все страницы перед локальной фильтрацией списка */
export async function apiAllPages<T extends { id: number }>(
  path: string,
  signal?: AbortSignal,
): Promise<T[]> {
  const items = new Map<number, T>()
  for (let page = 1; ; page += 1) {
    const data = await apiRequest<ApiPage<T>>(`${path}?page_size=100&page=${page}`, { signal })
    if (
      !Array.isArray(data.results) ||
      !Number.isSafeInteger(data.count) ||
      data.count < 0 ||
      data.page !== page ||
      !Number.isSafeInteger(data.page_size) ||
      data.page_size < 1
    ) {
      throw new ApiError(200, 'INVALID_RESPONSE')
    }
    for (const item of data.results) items.set(item.id, item)
    if (page * data.page_size >= data.count) return [...items.values()]
    if (!data.results.length) throw new ApiError(200, 'INVALID_RESPONSE')
  }
}

/** Функция, отличающая отказ в доступе от временной ошибки запроса */
export function isAccessError(error: unknown): boolean {
  return error instanceof ApiError && [401, 403].includes(error.status)
}

/** Функция, возвращающая безопасное сообщение об ошибке для пользователя */
export function apiErrorMessage(error: unknown): string {
  if (isAccessError(error)) return 'Войдите в активный аккаунт поставщика ресурсов.'
  if (error instanceof ApiError) {
    if (error.code === 'RESOURCE_HAS_ACTIVE_BOOKINGS') {
      return 'Ресурс нельзя скрыть: у него есть действующие подтверждённые бронирования.'
    }
    if (error.status === 404) return 'Ресурс не найден или больше недоступен.'
    if (error.status === 400) return 'Проверьте введённые данные и попробуйте ещё раз.'
    return 'Не удалось выполнить запрос. Попробуйте ещё раз.'
  }
  return 'Не удалось связаться с сервером. Проверьте соединение и попробуйте ещё раз.'
}
