import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import { DateTime } from 'luxon'
import App from '../App'
import BlocksPage from '../features/manager/BlocksPage'
import { managerSession, response } from './apiFixtures'

const blocksUrl = '/api/v1/manager/resources/5/blocks/'
const zone = 'Europe/Moscow'
const tomorrow = DateTime.now().setZone(zone).startOf('day').plus({ days: 1 })

const RESOURCE = {
  id: 5,
  name: 'Аудитория 101',
  kind: 'UNIVERSITY_ROOM',
  category: 1,
  price: '1200.50',
  capacity: 30,
  manager: 7,
  is_active: true,
  status: 'ACTIVE',
  moderation_status: 'APPROVED',
  rejection_reason: '',
  created_at: '2026-12-11T10:00:00Z',
  updated_at: '2026-12-11T10:00:00Z',
}

/** Функция, создающая блокировку в формате API календаря */
function block(id: number, hours: [number, number], reason: string) {
  return {
    id,
    type: 'block',
    title: reason || 'Блокировка',
    reason,
    status: 'active',
    resource_id: 5,
    resource_name: RESOURCE.name,
    start: tomorrow.plus({ hours: hours[0] }).toISO()!,
    end: tomorrow.plus({ hours: hours[1] }).toISO()!,
  }
}

const booking = {
  id: 3,
  type: 'booking',
  title: 'Бронирование — Анна Петрова',
  status: 'confirmed',
  resource_id: 5,
  resource_name: RESOURCE.name,
  start: tomorrow.plus({ hours: 14 }).toISO()!,
  end: tomorrow.plus({ hours: 15 }).toISO()!,
}

describe('Блокировки ресурса (TG-166)', () => {
  let container: HTMLDivElement
  let root: Root
  let fetchMock: Mock<typeof fetch>
  let stored: ReturnType<typeof block>[]
  let posts: Record<string, string>[]
  let deletes: string[]

  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    stored = [block(1, [9, 18], 'Ремонт')]
    posts = []
    deletes = []
    fetchMock = vi.fn<typeof fetch>()
    fetchMock.mockImplementation(async (input: RequestInfo | URL, options?: RequestInit) => {
      const url = new URL(String(input), 'http://localhost')
      if (url.pathname === '/api/v1/auth/session/') return response(managerSession)
      if (url.pathname === '/api/v1/manager/resources/5/') return response(RESOURCE)
      if (url.pathname === blocksUrl && !options?.method) {
        const results = stored.map(({ id, start, end, reason }) => ({
          id,
          start_at: start,
          end_at: end,
          reason,
        }))
        return response({ count: results.length, page: 1, page_size: 100, results })
      }
      if (url.pathname === '/api/v1/manager/calendar/') {
        const from = Date.parse(url.searchParams.get('start')!)
        const to = Date.parse(url.searchParams.get('end')!)
        const events = [...stored, booking].filter(
          (item) => Date.parse(item.start) < to && Date.parse(item.end) > from,
        )
        return response(events)
      }
      if (url.pathname === blocksUrl && options?.method === 'POST') {
        const body = JSON.parse(String(options.body)) as Record<string, string>
        posts.push(body)
        const created = { ...block(10 + posts.length, [0, 1], body.reason) }
        created.start = body.start_at
        created.end = body.end_at
        stored = [...stored, created]
        return response({ id: created.id, ...body }, 201)
      }
      const removed = url.pathname.match(/^\/api\/v1\/manager\/resources\/5\/blocks\/(\d+)\/$/)
      if (removed && options?.method === 'DELETE') {
        deletes.push(removed[1])
        stored = stored.filter((item) => item.id !== Number(removed[1]))
        return response(null, 204)
      }
      return response({ code: 'NOT_FOUND' }, 404)
    })
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    container.remove()
    window.history.replaceState({}, '', '/')
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  async function render(): Promise<void> {
    await act(async () => root.render(<BlocksPage resourceId={5} />))
  }

  function button(text: string): HTMLButtonElement {
    const found = [...container.querySelectorAll('button')].find(
      (item) => item.textContent?.trim() === text,
    )
    if (!found) throw new Error(`Кнопка «${text}» не найдена`)
    return found
  }

  async function click(element: HTMLElement): Promise<void> {
    await act(async () => element.click())
  }

  /** Функция, вводящая значение в поле формы так, как это делает пользователь */
  async function type(label: string, value: string): Promise<void> {
    const field = [...container.querySelectorAll('label')]
      .find((item) => item.textContent?.startsWith(label))!
      .querySelector('input')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, value)
      field.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }

  async function submit(): Promise<void> {
    await act(async () =>
      container
        .querySelector('form')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })),
    )
  }

  const local = (date: DateTime): string => date.toFormat("yyyy-MM-dd'T'HH:mm")

  it('открывает страницу из адреса ресурса после проверки сессии', async () => {
    window.history.replaceState({}, '', '/manager/resources/5/blocks')
    await act(async () => root.render(<App />))
    await act(async () => vi.dynamicImportSettled())

    expect(container.querySelector('h1')?.textContent).toBe('Блокировки')
    expect(container.textContent).toContain('Аудитория 101')
  })

  it('загружает блокировки выбранного ресурса без запроса броней клиентов', async () => {
    await render()
    expect(fetchMock).toHaveBeenCalledWith(blocksUrl + '?page_size=100&page=1', expect.anything())
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/calendar/'))).toBe(false)
    const items = container.querySelectorAll('.blocks-item')
    expect(items).toHaveLength(1)
    expect(items[0].textContent).toContain('Ремонт')
    expect(items[0].textContent).toContain('09:00')
    expect(container.textContent).not.toContain('Анна Петрова')
  })

  it('показывает пустое состояние', async () => {
    stored = []
    await render()
    expect(container.textContent).toContain('Закрытых периодов нет')
  })

  it('добавляет блокировку в московском времени и обновляет список', async () => {
    await render()
    await type('Начало', local(tomorrow.plus({ days: 1, hours: 10 })))
    await type('Окончание', local(tomorrow.plus({ days: 1, hours: 12 })))
    await type('Причина', '  Санобработка ')
    await submit()

    expect(posts).toEqual([
      {
        start_at: tomorrow.plus({ days: 1, hours: 10 }).toUTC().toISO(),
        end_at: tomorrow.plus({ days: 1, hours: 12 }).toUTC().toISO(),
        reason: 'Санобработка',
      },
    ])
    expect(container.textContent).toContain('Блокировка добавлена.')
    expect(container.querySelectorAll('.blocks-item')).toHaveLength(2)
    expect(container.textContent).toContain('Санобработка')
  })

  it('проверяет интервал до запроса', async () => {
    await render()
    await type('Начало', local(tomorrow.plus({ hours: 12 })))
    await type('Окончание', local(tomorrow.plus({ hours: 11 })))
    await submit()
    expect(container.textContent).toContain('Окончание должно быть позже начала.')

    const yesterday = tomorrow.minus({ days: 2 })
    await type('Начало', local(yesterday))
    await type('Окончание', local(yesterday.plus({ hours: 1 })))
    await submit()
    expect(container.textContent).toContain('Блокировка не может начинаться в прошлом.')
    expect(posts).toHaveLength(0)
  })

  it('предупреждает о пересечении и создаёт после подтверждения', async () => {
    await render()
    await type('Начало', local(tomorrow.plus({ hours: 14 })))
    await type('Окончание', local(tomorrow.plus({ hours: 16 })))
    await submit()

    expect(container.textContent).toContain('уже есть бронирование или блокировка')
    expect(posts).toHaveLength(0)

    await click(button('Всё равно добавить'))
    expect(posts).toHaveLength(1)
  })

  it('удаляет блокировку только после подтверждения', async () => {
    await render()
    await click(container.querySelector<HTMLElement>('button[aria-label^="Удалить блокировку"]')!)
    expect(deletes).toHaveLength(0)

    await click(button('Отмена'))
    expect(container.textContent).not.toContain('Да, удалить')

    await click(container.querySelector<HTMLElement>('button[aria-label^="Удалить блокировку"]')!)
    await click(button('Да, удалить'))

    expect(deletes).toEqual(['1'])
    expect(container.textContent).toContain('Блокировка удалена.')
    expect(container.querySelectorAll('.blocks-item')).toHaveLength(0)
  })

  it('сообщает, если блокировку уже удалили', async () => {
    const normal = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation((input, options) =>
      options?.method === 'DELETE'
        ? Promise.resolve(response({ code: 'NOT_FOUND' }, 404))
        : normal(input, options),
    )
    await render()
    await click(container.querySelector<HTMLElement>('button[aria-label^="Удалить блокировку"]')!)
    await click(button('Да, удалить'))
    expect(container.textContent).toContain('Блокировка уже удалена или недоступна.')
  })

  it('отображает блокировку спустя более пяти лет сразу после создания', async () => {
    await render()
    const start = tomorrow.plus({ years: 6, hours: 10 })
    await type('Начало', local(start))
    await type('Окончание', local(start.plus({ hours: 1 })))
    await type('Причина', 'Капремонт')
    await submit()
    expect(posts).toHaveLength(1)
    expect(container.querySelector('.blocks-list')?.textContent).toContain('Капремонт')
    expect(container.querySelector('.blocks-list')?.textContent).toContain(String(start.year))
  })

  it('не принимает следующую операцию, пока список после удаления не обновился', async () => {
    await render()
    await click(button('Удалить'))
    let resolveList!: (value: Response) => void
    const pending = new Promise<Response>((resolve) => {
      resolveList = resolve
    })
    const normal = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation((input, options) =>
      String(input).startsWith(blocksUrl + '?') ? pending : normal(input, options),
    )
    await click(button('Да, удалить'))
    expect(button('Добавить блокировку').disabled).toBe(true)
    await submit()
    expect(posts).toHaveLength(0)
    await act(async () => resolveList(response({ count: 0, page: 1, page_size: 100, results: [] })))
    expect(button('Добавить блокировку').disabled).toBe(false)
    expect(container.querySelectorAll('.blocks-item')).toHaveLength(0)
  })

  it('при сбое обновления скрывает старый список и повторяет только чтение', async () => {
    await render()
    const normal = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation((input, options) =>
      String(input).startsWith(blocksUrl + '?')
        ? Promise.resolve(response({}, 503))
        : normal(input, options),
    )
    await click(button('Удалить'))
    await click(button('Да, удалить'))
    expect(container.querySelector('[role=alert]')?.textContent).toContain('Не удалось обновить')
    expect(container.textContent).not.toContain('Ремонт')
    fetchMock.mockImplementation(normal)
    await click(button('Повторить'))
    expect(container.textContent).toContain('Закрытых периодов нет')
    expect(deletes).toEqual(['1'])
  })

  it('скрывает данные при отзыве доступа во время удаления', async () => {
    await render()
    await click(button('Удалить'))
    fetchMock.mockResolvedValueOnce(response({ code: 'ACCESS_DENIED' }, 403))
    await click(button('Да, удалить'))
    expect(container.querySelector('[role=alert]')).not.toBeNull()
    expect(container.querySelector('form')).toBeNull()
    expect(container.textContent).not.toContain('Ремонт')
    expect(fetchMock.mock.lastCall?.[1]?.method).toBe('DELETE')
  })

  it('не открывает страницу чужого ресурса по прямой ссылке', async () => {
    window.history.replaceState({}, '', '/manager/resources/42/blocks')
    await act(async () => root.render(<App />))
    await act(async () => vi.dynamicImportSettled())
    expect(container.querySelector('[role=alert]')?.textContent).toContain(
      'Не удалось открыть блокировки',
    )
    expect(container.querySelector('form')).toBeNull()
    expect(container.querySelector('.blocks-list')).toBeNull()
  })

  it('не показывает форму при неверном ответе списка блокировок', async () => {
    const normal = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation((input, options) =>
      String(input).startsWith(blocksUrl + '?')
        ? Promise.resolve(
            response({ count: 1, page: 1, page_size: 100, results: [{ id: 8, reason: 'Ремонт' }] }),
          )
        : normal(input, options),
    )
    await render()
    expect(container.textContent).toContain('Не удалось открыть блокировки')
    expect(container.querySelector('form')).toBeNull()
  })
})
