import { within } from '@testing-library/dom'
import userEvent from '@testing-library/user-event'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { managerSession, response } from './apiFixtures'

const path = '/api/v1/provider/bookings/'
const item = {
  id: 7,
  client: { name: 'Анна Петрова', email: 'anna@example.org' },
  resource: { name: 'Аудитория 101' },
  status: 'CONFIRMED',
  period: { start_at: '2099-12-10T07:00:00Z', end_at: '2099-12-10T09:00:00Z' },
  created_at: '2026-10-10T01:00:00Z',
  guests: 3,
}

function page(results: unknown[], number = 1, count = results.length) {
  return response({ page: number, page_size: 12, count, results })
}

describe('Входящие бронирования TG-151', () => {
  let root: ReturnType<typeof createRoot>
  let container: HTMLDivElement
  const fetchMock = vi.fn<typeof fetch>()
  let booking: typeof item

  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    window.history.replaceState({}, '', '/manager/bookings')
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    booking = { ...item }
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockImplementation(async (input, options) => {
      const url = new URL(String(input), 'http://localhost')
      if (url.pathname === '/api/v1/auth/session/') return response(managerSession)
      if (url.pathname === '/api/v1/manager/resources/')
        return page([{ id: 4, name: 'Аудитория 101' }])
      if (url.pathname === path) {
        const status = url.searchParams.get('status')
        return page(!status || booking.status === status ? [booking] : [])
      }
      if (url.pathname === path + '7/') return response(booking)
      if (url.pathname === path + '7/cancel/' && options?.method === 'POST') {
        booking = { ...booking, status: 'CANCELLED' }
        return response(booking)
      }
      return response({}, 404)
    })
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    container.remove()
    window.history.replaceState({}, '', '/')
    document.cookie = 'csrftoken=; Max-Age=0; path=/'
    vi.unstubAllGlobals()
    fetchMock.mockReset()
  })

  async function render() {
    await act(async () => root.render(<App />))
    await act(async () => vi.dynamicImportSettled())
  }

  async function click(text: string) {
    const button = [...container.querySelectorAll('button')].find((el) => el.textContent === text)!
    await act(async () => button.click())
  }

  async function filter(label: string, value: string) {
    const field = [...container.querySelectorAll('label')]
      .find((el) => el.textContent?.trim().startsWith(label))!
      .querySelector('input,select') as HTMLInputElement | HTMLSelectElement
    await act(async () => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')!.set!.call(
        field,
        value,
      )
      field.dispatchEvent(new Event('change', { bubbles: true }))
    })
  }

  function query() {
    return new URL(String(fetchMock.mock.lastCall![0]), 'http://localhost').searchParams
  }

  it('позволяет открыть и закрыть детали с клавиатуры без отмены брони TG-152', async () => {
    const user = userEvent.setup()
    await render()
    const page = within(container)
    const filters = within(page.getByRole('search', { name: 'Фильтры бронирований' }))
    expect(filters.getByRole('combobox', { name: 'Ресурс' })).toBeTruthy()
    expect(filters.getByRole('combobox', { name: 'Статус' })).toBeTruthy()
    expect(filters.getByLabelText('Дата с')).toBeTruthy()
    expect(filters.getByLabelText('Дата по')).toBeTruthy()
    const details = page.getByRole('button', { name: 'Подробнее о бронировании №7' })
    details.focus()
    await act(async () => user.keyboard('{Enter}'))
    const dialog = page.getByRole('dialog', { name: 'Бронирование №7' })
    expect(dialog.contains(document.activeElement)).toBe(true)
    const controls = within(dialog)
    await act(async () => user.tab())
    expect(document.activeElement).toBe(controls.getByRole('button', { name: 'Отменить бронь' }))
    await act(async () => user.keyboard('{Enter}'))
    expect(controls.getByRole('alert').textContent).toContain('Восстановить бронь будет нельзя')
    expect(controls.getByRole('button', { name: 'Подтвердить отмену' })).toBeTruthy()
    // Нативный dialog отправляет cancel при нажатии Escape.
    await act(async () => {
      dialog.dispatchEvent(new Event('cancel', { cancelable: true }))
    })
    expect(page.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(details)
    expect(fetchMock.mock.calls.some(([, options]) => options?.method === 'POST')).toBe(false)
  })

  it('показывает свои заявки и карточку с контактами и временем Москвы', async () => {
    await render()
    expect(container.querySelector('nav [aria-current]')?.textContent).toBe('Бронирования')
    expect(container.querySelector('h1')?.textContent).toBe('Бронирования')
    expect(container.querySelector('.incoming-list')?.textContent).toContain('Аудитория 101')
    await click('Подробнее')
    expect(fetchMock.mock.lastCall?.[0]).toBe(path + '7/')
    const text = container.querySelector('dialog')?.textContent
    for (const value of [
      '№7',
      'Анна Петрова',
      'anna@example.org',
      '10:00',
      '12:00',
      'Гостей3',
      'Подтверждено',
    ])
      expect(text).toContain(value)
  })

  it('сочетает фильтры, исключает неверный диапазон и сбрасывает параметры', async () => {
    await render()
    await filter('Ресурс', '4')
    await filter('Статус', 'CONFIRMED')
    await filter('Дата с', '2099-12-10')
    const calls = fetchMock.mock.calls.length
    await filter('Дата по', '2099-12-09')
    expect(fetchMock).toHaveBeenCalledTimes(calls)
    expect(container.querySelector('[role=alert]')?.textContent).toContain('раньше начала')
    await filter('Дата по', '2099-12-10')
    expect(Object.fromEntries(query())).toEqual({
      resource_id: '4',
      status: 'CONFIRMED',
      date_from: '2099-12-10',
      date_to: '2099-12-10',
      page: '1',
      page_size: '12',
    })
    await click('Сбросить')
    expect(Object.fromEntries(query())).toEqual({ page: '1', page_size: '12' })
  })

  it('отправляет POST с CSRF только после подтверждения и перечитывает список', async () => {
    document.cookie = 'csrftoken=token; path=/'
    await render()
    await click('Подробнее')
    await click('Отменить бронь')
    await click('Назад')
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
    await click('Отменить бронь')
    await click('Подтвердить отмену')
    const [url, init] = fetchMock.mock.calls.at(-2)!
    expect(url).toBe(path + '7/cancel/')
    expect(init?.method).toBe('POST')
    expect(new Headers(init?.headers).get('X-CSRFToken')).toBe('token')
    expect(container.querySelector('dialog')).toBeNull()
    expect(container.querySelector('.pill[data-status="CANCELLED"]')?.textContent).toBe('Отменено')
    expect(container.textContent).toContain('Бронирование №7 отменено.')
  })

  it.each(['CANCELLED', 'COMPLETED', 'EXPIRED'])('скрывает отмену для %s', async (status) => {
    if (status === 'EXPIRED')
      booking.period = { start_at: '2020-01-01T10:00Z', end_at: '2020-01-01T11:00Z' }
    else booking.status = status
    await render()
    await click('Подробнее')
    expect(container.querySelector('dialog dl')).not.toBeNull()
    expect(container.querySelector('.booking-cancel')).toBeNull()
  })

  it('сохраняет подтверждение при сбое и обновляет устаревшие данные при конфликте', async () => {
    await render()
    await filter('Статус', 'CONFIRMED')
    await click('Подробнее')
    await click('Отменить бронь')
    fetchMock.mockResolvedValueOnce(response({}, 500))
    await click('Подтвердить отмену')
    expect(container.querySelector('dialog')?.textContent).toContain('Не удалось выполнить')
    booking.status = 'CANCELLED'
    fetchMock.mockResolvedValueOnce(response({ code: 'ALREADY_CANCELLED' }, 409))
    await click('Подтвердить отмену')
    expect(container.textContent).toContain('уже отменено')
    expect(container.textContent).toContain('Бронирований нет')
    expect(query().get('status')).toBe('CONFIRMED')
  })

  it('возвращает предыдущую страницу после отмены последней подходящей брони', async () => {
    await render()
    fetchMock.mockResolvedValueOnce(page([booking], 1, 13))
    await filter('Статус', 'CONFIRMED')
    fetchMock.mockResolvedValueOnce(page([booking], 2, 13))
    await click('Далее')
    expect(query().get('page')).toBe('2')
    await click('Подробнее')
    await click('Отменить бронь')
    fetchMock
      .mockResolvedValueOnce(response({ ...booking, status: 'CANCELLED' }))
      .mockResolvedValueOnce(page([], 2, 12))
    await click('Подтвердить отмену')
    expect(query().get('page')).toBe('1')
    expect(query().get('status')).toBe('CONFIRMED')
  })

  it('отбрасывает запоздалый ответ при смене фильтра', async () => {
    await render()
    let finish!: (value: Response) => void
    fetchMock.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve
      }),
    )
    await filter('Статус', 'CONFIRMED')
    await filter('Статус', 'CANCELLED')
    await act(async () => finish(page([booking])))
    expect(container.textContent).toContain('Бронирований нет')
    expect(container.querySelector('.incoming-list')).toBeNull()
  })

  it('не запрашивает заявки без роли менеджера', async () => {
    fetchMock.mockResolvedValueOnce(response({ user: null }))
    await render()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(container.textContent).toContain('Доступ только поставщикам')
  })
})
