import { within } from '@testing-library/dom'
import userEvent from '@testing-library/user-event'
import FullCalendar from '@fullcalendar/react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DateTime } from 'luxon'
import CalendarPage from '../features/manager/calendar/CalendarPage'
import App from '../App'
import { managerSession, resource, response } from './apiFixtures'

const zone = 'Europe/Moscow'
const day = DateTime.now().setZone(zone).startOf('day')
const booking = {
  id: 8,
  type: 'booking',
  title: 'Бронирование — Анна Петрова',
  resource_id: 1,
  resource_name: 'Зал',
  status: 'confirmed',
  start: day.plus({ hours: 10 }).toUTC().toISO(),
  end: day.plus({ hours: 11 }).toUTC().toISO(),
}
const block = {
  ...booking,
  type: 'block',
  status: 'active',
  reason: 'Ремонт',
  title: 'Ремонт',
  start: day.plus({ hours: 12 }).toISO(),
  end: day.plus({ hours: 13 }).toISO(),
}
const resources = [resource({ id: 1, name: 'Зал' }), resource({ id: 2, name: 'Кафе' })]
const calendarPath = '/api/v1/manager/calendar/'

describe('Календарь менеджера', () => {
  let container: HTMLDivElement
  let root: ReturnType<typeof createRoot>
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockImplementation(async (input) => {
      if (String(input).startsWith('/api/v1/manager/resources/?')) {
        return response({ page: 1, page_size: 100, count: 2, results: resources })
      }
      if (String(input).startsWith(calendarPath)) return response([booking, block])
      return response({ code: 'NOT_FOUND' }, 404)
    })
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    container.remove()
    fetchMock.mockReset()
    window.history.replaceState({}, '', '/')
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  async function render() {
    await act(async () => root.render(<CalendarPage />))
  }

  async function click(selector: string) {
    await act(async () => container.querySelector<HTMLElement>(selector)!.click())
  }

  function query() {
    const calls = fetchMock.mock.calls.filter(([url]) => String(url).startsWith(calendarPath))
    return new URL(String(calls.at(-1)![0]), 'http://localhost').searchParams
  }

  async function filter(value: string) {
    const select = container.querySelector('select')!
    await act(async () => {
      select.value = value
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
  }

  it('даёт открыть событие без мыши и возвращает фокус после отмены', async () => {
    const user = userEvent.setup()
    await render()
    const page = within(container)
    const blockButton = page.getByRole('button', { name: /Блокировка.*Зал.*12:00.*Ремонт/ })
    expect(blockButton.tabIndex).toBe(0)
    expect(
      page.getByRole('button', { name: /Бронирование.*Анна Петрова.*Зал.*10:00/ }).tabIndex,
    ).toBe(0)
    blockButton.focus()
    await act(async () => user.keyboard('{Enter}'))
    const dialog = page.getByRole('dialog', { name: 'Удалить блокировку?' })
    expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Отмена' }))
    await act(async () => user.keyboard('{Enter}'))
    expect(page.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(blockButton)
    expect(fetchMock.mock.calls.some(([, options]) => options?.method === 'DELETE')).toBe(false)
  })

  it('открывает подписанную форму блокировки без выбора ячейки мышью', async () => {
    const user = userEvent.setup()
    await render()
    const page = within(container)
    page.getByRole('button', { name: 'Создать блокировку' }).focus()
    await act(async () => user.keyboard('{Enter}'))
    const dialog = within(page.getByRole('dialog', { name: 'Новая блокировка' }))
    expect(document.activeElement).toBe(dialog.getByRole('combobox', { name: 'Ресурс' }))
    for (const label of ['Начало', 'Окончание', 'Причина (необязательно)']) {
      await act(async () => user.tab())
      expect(document.activeElement).toBe(dialog.getByLabelText(label))
    }
  })

  it('открывает маршрут через проверку сессии менеджера', async () => {
    window.history.replaceState({}, '', '/manager/calendar/')
    fetchMock.mockResolvedValueOnce(response(managerSession))
    await act(async () => root.render(<App />))
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/auth/session/')
    expect(container.querySelector('nav [aria-current=page]')?.textContent).toBe('Календарь')
    expect(container.querySelector('h1')?.textContent).toBe('Календарь')
    expect(container.querySelector('.fc-event.calendar-booking')).not.toBeNull()
  })

  it('не запрашивает календарь без роли менеджера', async () => {
    window.history.replaceState({}, '', '/manager/calendar')
    fetchMock.mockResolvedValueOnce(response({ user: null }))
    await act(async () => root.render(<App />))
    expect(container.textContent).toContain('Доступ только поставщикам')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('показывает события с одинаковыми ID и московским временем за видимые дни', async () => {
    await render()
    const cells = container.querySelectorAll('.fc-daygrid-day')
    expect(cells[0].classList.contains('fc-day-mon')).toBe(true)
    const start = DateTime.fromISO(query().get('start')!, { zone })
    expect(start.toISODate()).toBe(cells[0].getAttribute('data-date'))
    expect(start.hour).toBe(0)
    expect(DateTime.fromISO(query().get('end')!, { zone }).diff(start, 'days').days).toBe(
      cells.length,
    )
    expect(query().has('resource_id')).toBe(false)
    expect(container.querySelector('.fc-event.calendar-booking')?.textContent).toContain('10:00')
    expect(container.querySelector('.fc-event.calendar-block')?.textContent).toContain('Ремонт')
    await filter('2')
    expect(query().get('resource_id')).toBe('2')
    await filter('')
    expect(query().has('resource_id')).toBe(false)
  })

  it('запрашивает неделю с понедельника, предыдущий, следующий и текущий периоды', async () => {
    await render()
    await click('.fc-timeGridWeek-button')
    const start = () => DateTime.fromISO(query().get('start')!, { zone })
    expect(start().toMillis()).toBe(day.startOf('week').toMillis())
    expect(DateTime.fromISO(query().get('end')!, { zone }).diff(start(), 'days').days).toBe(7)
    await click('.fc-prev-button')
    expect(start().toMillis()).toBe(day.startOf('week').minus({ weeks: 1 }).toMillis())
    await click('.fc-next-button')
    await click('.fc-next-button')
    expect(start().toMillis()).toBe(day.startOf('week').plus({ weeks: 1 }).toMillis())
    await click('.fc-today-button')
    expect(start().toMillis()).toBe(day.startOf('week').toMillis())
    await click('.fc-dayGridMonth-button')
    expect(container.querySelector('.fc-daygrid-day')).not.toBeNull()
  })

  it('игнорирует запоздалый ответ и убирает устаревшие события при загрузке', async () => {
    await render()
    let resolve!: (value: Response) => void
    fetchMock.mockReturnValueOnce(
      new Promise((done) => {
        resolve = done
      }),
    )
    await filter('1')
    expect(container.textContent).toContain('Загружаем события')
    expect(container.querySelector('.fc-event')).toBeNull()
    fetchMock.mockResolvedValueOnce(response([]))
    await filter('2')
    await act(async () => resolve(response([booking])))
    expect(container.textContent).toContain('Нет событий')
    expect(container.querySelector('.fc-event')).toBeNull()
  })

  it('повторяет загрузку после ошибки', async () => {
    await render()
    fetchMock.mockResolvedValueOnce(response({}, 500))
    await filter('1')
    expect(container.querySelector('[role=alert]')).not.toBeNull()
    await click('[role=alert] button')
    expect(container.querySelector('.fc-event.calendar-block')).not.toBeNull()
  })

  it('сохраняет полное название в подсказке и диалоге при компактном отображении события', async () => {
    const name = 'А'.repeat(255)
    const reason = 'Проверка '.repeat(60).trim()
    const serve = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation((input, options) =>
      String(input).startsWith(calendarPath)
        ? Promise.resolve(response([{ ...block, resource_name: name, reason, title: reason }]))
        : serve(input, options),
    )
    await render()
    const event = container.querySelector<HTMLElement>('.fc-event.calendar-block')!
    expect(event.title).toContain(name)
    expect(event.getAttribute('aria-label')).toContain(reason)
    expect(event.getAttribute('aria-label')).toContain('12:00')
    await click('.fc-event.calendar-block')
    const details = container.querySelector('dialog dl')!
    expect(details.textContent).toContain(name)
    expect(details.textContent).toContain(reason)
  })

  it('показывает карточку входящей брони и повторяет запрос после сбоя', async () => {
    await render()
    fetchMock.mockResolvedValueOnce(response({}, 500))
    await click('.fc-event.calendar-booking')
    expect(fetchMock.mock.lastCall?.[0]).toBe('/api/v1/provider/bookings/8/')
    expect(container.querySelector('dialog [role=alert]')).not.toBeNull()
    fetchMock.mockResolvedValueOnce(
      response({
        id: 8,
        client: { name: 'Анна Петрова', email: 'anna@example.org' },
        resource: { name: 'Зал' },
        guests: 3,
        status: 'CONFIRMED',
        created_at: booking.start,
        period: { start_at: booking.start, end_at: booking.end },
      }),
    )
    await click('dialog [role=alert] button')
    const text = container.querySelector('dialog')!.textContent
    for (const value of [
      '№8',
      'Анна Петрова',
      'Зал',
      'anna@example.org',
      '10:00',
      '11:00',
      'Подтверждено',
      'Гостей3',
    ]) {
      expect(text).toContain(value)
    }
    await click('dialog .manager-actions button')
    expect(container.querySelector('dialog')).toBeNull()
  })

  it('отменяет удаление, сохраняет диалог при ошибке, обновляет сетку после DELETE', async () => {
    await render()
    await click('.fc-event.calendar-block')
    expect(container.querySelector('dialog')?.textContent).toContain('Ремонт')
    await click('dialog button[type=button]')
    expect(fetchMock.mock.calls.some(([, options]) => options?.method === 'DELETE')).toBe(false)
    await click('.fc-event.calendar-block')
    fetchMock.mockResolvedValueOnce(response({}, 500))
    await click('dialog button[type=submit]')
    expect(container.querySelector('dialog [role=alert]')).not.toBeNull()
    fetchMock.mockResolvedValueOnce(response(null, 204)).mockResolvedValueOnce(response([booking]))
    await click('dialog button[type=submit]')
    const [url, options] = fetchMock.mock.calls.at(-2)!
    expect(url).toBe('/api/v1/manager/resources/1/blocks/8/')
    expect(options?.method).toBe('DELETE')
    expect(container.querySelector('dialog')).toBeNull()
    expect(container.querySelector('.fc-event.calendar-block')).toBeNull()
    expect(container.querySelector('.fc-event.calendar-booking')).not.toBeNull()
  })

  function field(name: string) {
    return container.querySelector<HTMLInputElement>(`dialog [name="${name}"]`)!
  }

  // happy-dom не рассчитывает координаты сетки. Передаём выбранную ячейку через API FullCalendar.
  async function selectSlot(date: DateTime, allDay: boolean) {
    const mounted = vi.spyOn(FullCalendar.prototype, 'componentDidMount')
    await render()
    const instance = mounted.mock.instances[0] as unknown as FullCalendar
    mounted.mockRestore()
    if (!allDay) await click('.fc-timeGridWeek-button')
    await filter('1')
    const api = instance.getApi()
    await act(async () => {
      api.getOption('dateClick')!({
        date: date.toJSDate(),
        dateStr: date.toISO()!,
        allDay,
        dayEl: container,
        jsEvent: new MouseEvent('click'),
        view: api.view,
      })
    })
  }

  it.each([true, false])(
    'заполняет выбранный день или слот и фильтр ресурса (allDay=%s)',
    async (allDay) => {
      const selected = day.plus({ days: 2, hours: 16, minutes: 30 })
      await selectSlot(selected, allDay)
      expect(field('resource').value).toBe('1')
      expect(field('start').value).toBe(selected.toISODate() + (allDay ? 'T09:00' : 'T16:30'))
      expect(field('end').value).toBe(selected.toISODate() + (allDay ? 'T10:00' : 'T17:30'))
      const before = query().toString()
      const created = { ...block, id: 9, title: 'Проверка', reason: 'Проверка' }
      field('reason').value = 'Проверка'
      fetchMock
        .mockResolvedValueOnce(response([]))
        .mockResolvedValueOnce(response({ id: 9 }, 201))
        .mockResolvedValueOnce(response([booking, created]))
      await click('dialog button[type=submit]')
      const [url, options] = fetchMock.mock.calls.at(-2)!
      expect(url).toBe('/api/v1/manager/resources/1/blocks/')
      expect(options?.method).toBe('POST')
      expect(JSON.parse(String(options?.body)).start_at).toBe(
        selected.toISODate() + (allDay ? 'T09:00' : 'T16:30') + ':00.000+03:00',
      )
      expect(container.querySelector('dialog')).toBeNull()
      expect(query().toString()).toBe(before)
      if (allDay)
        expect(container.querySelector('.fc-event.calendar-block')?.textContent).toContain(
          'Проверка',
        )
    },
  )

  it('проверяет даты, предупреждает о пересечении, сохраняет данные при ошибке POST', async () => {
    await render()
    await click('.calendar-info button')
    expect(field('resource').value).toBe('')
    field('resource').value = '2'
    field('reason').value = 'Проверка'
    field('start').value = '2020-01-10T10:00'
    field('end').value = '2020-01-10T09:00'
    await click('dialog button[type=submit]')
    expect(container.querySelector('dialog [role=alert]')?.textContent).toContain('позже начала')
    field('end').value = '2020-01-10T11:00'
    await click('dialog button[type=submit]')
    expect(container.querySelector('dialog [role=alert]')?.textContent).toContain('в прошлом')
    const future = day.plus({ years: 1 }).toISODate()
    field('start').value = future + 'T10:00'
    field('end').value = future + 'T11:00'
    await click('dialog button[type=submit]')
    expect(query().get('resource_id')).toBe('2')
    expect(query().get('start')).toBe(future + 'T10:00:00.000+03:00')
    expect(container.querySelector('dialog [role=alert]')?.textContent).toContain('уже есть')
    expect(fetchMock.mock.calls.some(([, options]) => options?.method === 'POST')).toBe(false)
    fetchMock.mockResolvedValueOnce(response({}, 400))
    await click('dialog button[type=submit]')
    expect(fetchMock.mock.lastCall?.[0]).toBe('/api/v1/manager/resources/2/blocks/')
    expect(JSON.parse(String(fetchMock.mock.lastCall?.[1]?.body)).reason).toBe('Проверка')
    expect(container.querySelector('dialog [role=alert]')).not.toBeNull()
    expect(field('reason').value).toBe('Проверка')
    expect(field('resource').value).toBe('2')
  })
})
