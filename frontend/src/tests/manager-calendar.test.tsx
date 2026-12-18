import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DateTime } from 'luxon'
import CalendarPage from '../features/manager/calendar/CalendarPage'
import { response } from './apiFixtures'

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
const resources = [
  { id: 1, name: 'Зал' },
  { id: 2, name: 'Кафе' },
]
const calendarPath = '/api/v1/manager/calendar/'

describe('Календарь менеджера TG-150', () => {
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
})
