import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import App from '../App'
import { managerSession, resource, response } from './apiFixtures'
import type { ManagerResource } from '../features/manager/resourceTypes'

/** Функция, собирающая страницу серверного списка */
function page<T>(items: T[], number = 1): object {
  return {
    count: items.length,
    page: number,
    page_size: 100,
    results: items.slice((number - 1) * 100, number * 100),
  }
}

describe('Мои ресурсы', () => {
  let container: HTMLDivElement
  let root: Root
  let fetchMock: Mock<typeof fetch>

  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    window.history.replaceState({}, '', '/manager/resources')
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    fetchMock = vi.fn<typeof fetch>()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    container.remove()
    document.cookie = 'csrftoken=; Max-Age=0; path=/'
    window.history.replaceState({}, '', '/')
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  /** Функция, подменяющая только транспорт с сохранением настоящего API-клиента */
  function serve(items: ManagerResource[] = [resource()]): void {
    fetchMock.mockImplementation(async (input: RequestInfo | URL, options?: RequestInit) => {
      const url = new URL(String(input), 'http://localhost')
      if (options?.method === 'DELETE') return response(null, 204)
      if (url.pathname === '/api/v1/auth/session/') return response(managerSession)
      if (url.pathname === '/api/v1/manager/resources/') {
        return response(page(items, Number(url.searchParams.get('page') ?? 1)))
      }
      return response({ code: 'NOT_FOUND' }, 404)
    })
  }

  /** Функция, открывающая страницу с выполнением асинхронных обновлений React */
  async function renderPage(): Promise<void> {
    await act(async () => root.render(<App />))
  }

  /** Функция, изменяющая поле так же, как событие ввода пользователя */
  async function changeField(label: string, value: string): Promise<void> {
    const wrapper = [...container.querySelectorAll('label')].find((item) =>
      item.textContent?.trim().startsWith(label),
    )!
    const field = wrapper.querySelector('input, select') as HTMLInputElement | HTMLSelectElement
    await act(async () => {
      if (field instanceof HTMLSelectElement) {
        field.value = value
        field.dispatchEvent(new Event('change', { bubbles: true }))
      } else {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(
          field,
          value,
        )
        field.dispatchEvent(new Event('input', { bubbles: true }))
      }
    })
  }

  it.each([null, 'CLIENT', 'ADMIN'])(
    'не запрашивает ресурсы без роли менеджера (%s)',
    async (role) => {
      fetchMock.mockResolvedValue(
        response({ user: role ? { ...managerSession.user, role } : null }),
      )
      await renderPage()
      expect(container.textContent).toContain('Доступ только поставщикам')
      expect(fetchMock).toHaveBeenCalledTimes(1)
    },
  )

  it('не открывает кабинет при некорректном ответе сессии', async () => {
    fetchMock.mockResolvedValue(response({ user: { role: 'MANAGER' } }))
    await renderPage()
    expect(container.textContent).toContain('Не удалось проверить доступ')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it.each(['0', '-1', '01', '9007199254740992'])(
    'отклоняет некорректный ID %s до запроса карточки',
    async (id) => {
      serve()
      window.history.replaceState({}, '', `/manager/resources/${id}/edit`)
      await renderPage()
      expect(container.textContent).toContain('Страница не найдена')
      expect(fetchMock).toHaveBeenCalledTimes(1)
    },
  )

  it.each(['UNAUTHORIZED', 'ACCESS_DENIED'])('закрывает страницу при %s', async (code) => {
    fetchMock.mockResolvedValue(response({ code, details: {} }, 403))

    await renderPage()

    expect(container.textContent).toContain('Доступ только поставщикам')
    expect(container.querySelector('article')).toBeNull()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(String(fetchMock.mock.calls[0][0])).toBe('/api/v1/auth/session/')
  })

  it('показывает карточки, ID категорий, цены и рабочие адреса действий', async () => {
    serve([
      resource(),
      resource({ id: 2, name: 'Старый ресурс', category: null, price: null }),
      resource({ id: 3, name: 'Архивный ресурс', status: 'ARCHIVED', price: '0.00' }),
    ])

    await renderPage()

    expect(container.querySelectorAll('article')).toHaveLength(3)
    expect(container.textContent).toContain('Категория №1')
    expect(container.textContent).toContain('1\u00a0200,50')
    expect(container.textContent).toContain('Не указана')
    expect(container.textContent).toContain('0,00')
    expect(container.textContent).toContain('В архиве')
    expect(
      container
        .querySelector('a[aria-label="Редактировать «Аудитория 101»"]')
        ?.getAttribute('href'),
    ).toBe('/manager/resources/1/edit')
    expect(container.querySelector('a[href="/manager/resources/1/schedule"]')).not.toBeNull()
    expect(container.querySelector('a[href="/manager/resources/1/blocks"]')).not.toBeNull()
    expect(container.querySelector('a[href="/manager/resources/new"]')).not.toBeNull()
    for (const [input, options] of fetchMock.mock.calls) {
      expect(String(input)).not.toContain('provider=')
      expect(String(input)).not.toContain('/admin/')
      expect(String(input)).not.toContain('/categories/')
      expect((options as RequestInit).credentials).toBe('same-origin')
    }
  })

  it('показывает адрес в карточке только когда он задан', async () => {
    serve([resource({ address: 'Корпус М, 3 этаж' }), resource({ id: 2 })])

    await renderPage()

    const [withAddress, without] = [...container.querySelectorAll('article')]
    expect(withAddress.querySelector('h2 + p')?.textContent).toBe('Корпус М, 3 этаж')
    expect(without.querySelector('h2 + p')).toBeNull()
  })

  it('ищет и фильтрует по всем страницам собственных ресурсов', async () => {
    const items = Array.from({ length: 100 }, (_, index) => resource({ id: index + 1 }))
    items.push(resource({ id: 101, name: 'Уникальный номер', category: 2, is_active: false }))
    serve(items)
    await renderPage()
    expect(container.querySelectorAll('article')).toHaveLength(12)

    await changeField('Поиск по названию', 'УНИКАЛЬНЫЙ')
    await changeField('Категория', '2')
    await changeField('Статус', 'hidden')

    expect(container.querySelectorAll('article')).toHaveLength(1)
    expect(container.querySelector('article')?.textContent).toContain('Уникальный номер')
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes('page=2'))).toBe(true)
    await changeField('Статус', 'active')
    expect(container.textContent).toContain('Ничего не найдено')
    const reset = [...container.querySelectorAll('button')].find(
      (item) => item.textContent === 'Сбросить фильтры',
    )!
    await act(async () => reset.click())
    expect(container.querySelectorAll('article')).toHaveLength(12)
  })

  it('показывает загрузку до получения ресурсов и пустой список после', async () => {
    serve([])
    const normalFetch = fetchMock.getMockImplementation()!
    let resolveResources!: (value: Response) => void
    const pending = new Promise<Response>((resolve) => {
      resolveResources = resolve
    })
    fetchMock.mockImplementation((input: RequestInfo | URL, options?: RequestInit) =>
      String(input).includes('page_size=100') ? pending : normalFetch(input, options),
    )
    await renderPage()
    expect(container.textContent).toContain('Загружаем ресурсы…')
    expect(container.querySelector('article')).toBeNull()

    await act(async () => resolveResources(response(page([]))))

    expect(container.textContent).toContain('Здесь появятся ваши ресурсы')
    expect(container.textContent).not.toContain('Загружаем ресурсы…')
  })

  it('показывает ошибку загрузки, если в ответе нет названия ресурса', async () => {
    fetchMock
      .mockResolvedValueOnce(response(managerSession))
      .mockResolvedValueOnce(response(page([{ id: 1 }])))
    await renderPage()
    expect(container.textContent).toContain('Не удалось загрузить ресурсы')
    expect(container.querySelector('article')).toBeNull()
  })

  it('повторяет загрузку после ошибки сервера', async () => {
    serve()
    const normalFetch = fetchMock.getMockImplementation()!
    let isFailed = true
    fetchMock.mockImplementation((input: RequestInfo | URL, options?: RequestInit) =>
      isFailed && String(input).includes('page_size=100')
        ? Promise.resolve(response({ code: 'INTERNAL_ERROR' }, 500))
        : normalFetch(input, options),
    )
    await renderPage()
    expect(container.textContent).toContain('Не удалось загрузить ресурсы')
    isFailed = false

    await act(async () =>
      [...container.querySelectorAll('button')]
        .find((item) => item.textContent === 'Повторить')!
        .click(),
    )

    expect(container.querySelector('article')?.textContent).toContain('Аудитория 101')
  })

  it('скрывает ресурс через DELETE с CSRF и обновляет карточку', async () => {
    serve()
    document.cookie = 'csrftoken=manager-test-token; path=/'
    vi.stubGlobal(
      'confirm',
      vi.fn(() => true),
    )
    await renderPage()

    await act(async () =>
      container
        .querySelector<HTMLButtonElement>('button[aria-label="Скрыть «Аудитория 101»"]')!
        .click(),
    )

    const [input, options] = fetchMock.mock.calls.find(([, init]) => init?.method === 'DELETE')!
    expect(input).toBe('/api/v1/manager/resources/1/')
    expect(new Headers((options as RequestInit).headers).get('X-CSRFToken')).toBe(
      'manager-test-token',
    )
    expect(container.querySelector('article')?.textContent).toContain('Скрыт')
    expect(
      container.querySelector<HTMLButtonElement>('button[aria-label="Скрыть «Аудитория 101»"]')!
        .disabled,
    ).toBe(true)
  })

  it('сохраняет активную карточку при конфликте бронирований', async () => {
    serve()
    const normalFetch = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation((input: RequestInfo | URL, options?: RequestInit) =>
      options?.method === 'DELETE'
        ? Promise.resolve(response({ code: 'RESOURCE_HAS_ACTIVE_BOOKINGS' }, 409))
        : normalFetch(input, options),
    )
    vi.stubGlobal(
      'confirm',
      vi.fn(() => true),
    )
    await renderPage()

    await act(async () =>
      container
        .querySelector<HTMLButtonElement>('button[aria-label="Скрыть «Аудитория 101»"]')!
        .click(),
    )

    expect(container.querySelector('[role="alert"]')?.textContent).toContain('бронирования')
    expect(container.querySelector('article')?.textContent).toContain('Активен')
  })

  it('не отправляет DELETE после отмены подтверждения', async () => {
    serve()
    vi.stubGlobal(
      'confirm',
      vi.fn(() => false),
    )
    await renderPage()

    await act(async () =>
      container
        .querySelector<HTMLButtonElement>('button[aria-label="Скрыть «Аудитория 101»"]')!
        .click(),
    )

    expect(fetchMock.mock.calls.some(([, options]) => options?.method === 'DELETE')).toBe(false)
  })

  it('показывает уведомление после сохранения формы', async () => {
    serve()
    window.history.replaceState({}, '', '/manager/resources?saved=updated')

    await renderPage()

    expect(container.textContent).toContain('Изменения сохранены.')
  })
})
