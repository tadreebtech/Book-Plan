import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import App from '../App'
import type { ScheduleRule } from '../features/manager/schedule'
import {
  copyDayToAll,
  rulesFromWeek,
  validateWeek,
  weekFromRules,
} from '../features/manager/schedule'

/** Функция, создающая ответ в реальном формате API */
function response(body: unknown, status = 200): Response {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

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

const MONDAY: ScheduleRule = { weekday: 0, start_time: '09:00:00', end_time: '18:00:00' }

describe('Часы работы ресурса: правила формы (TG-165)', () => {
  it('переводит правила API в форму и обратно без потерь', () => {
    const rules: ScheduleRule[] = [
      { weekday: 2, start_time: '14:00:00', end_time: '20:00:00' },
      { weekday: 2, start_time: '08:00:00', end_time: '12:00:00' },
      MONDAY,
    ]
    const week = weekFromRules(rules)

    expect(week[0]).toEqual({ open: true, ranges: [{ start: '09:00', end: '18:00' }] })
    expect(week[1]).toEqual({ open: false, ranges: [] })
    expect(week[2].ranges.map((range) => range.start)).toEqual(['08:00', '14:00'])
    expect(rulesFromWeek(week)).toEqual([
      MONDAY,
      { weekday: 2, start_time: '08:00:00', end_time: '12:00:00' },
      { weekday: 2, start_time: '14:00:00', end_time: '20:00:00' },
    ])
  })

  it('находит начало позже окончания и пересечения, но разрешает соседние интервалы', () => {
    const week = weekFromRules([
      { weekday: 0, start_time: '18:00:00', end_time: '09:00:00' },
      { weekday: 1, start_time: '09:00:00', end_time: '13:00:00' },
      { weekday: 1, start_time: '12:00:00', end_time: '15:00:00' },
      { weekday: 2, start_time: '09:00:00', end_time: '13:00:00' },
      { weekday: 2, start_time: '13:00:00', end_time: '18:00:00' },
    ])
    const errors = validateWeek(week)

    expect(errors[0].ranges[0]).toBe('Начало должно быть раньше окончания.')
    expect(errors[1].ranges[1]).toBe('Интервал пересекается с другим интервалом этого дня.')
    expect(errors[2]).toBeUndefined()
  })

  it('копирует день на всю неделю, включая выходной', () => {
    const copied = copyDayToAll(weekFromRules([MONDAY]), 0)
    expect(rulesFromWeek(copied)).toHaveLength(7)

    const closed = copyDayToAll(weekFromRules([MONDAY]), 6)
    expect(rulesFromWeek(closed)).toEqual([])
  })
})

describe('Часы работы ресурса: страница (TG-165)', () => {
  let container: HTMLDivElement
  let root: Root
  let fetchMock: Mock<typeof fetch>
  let stored: ScheduleRule[]
  let puts: unknown[]

  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    window.history.replaceState({}, '', '/manager/resources/5/schedule')
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    stored = [MONDAY]
    puts = []
    fetchMock = vi.fn<typeof fetch>()
    fetchMock.mockImplementation(async (input: RequestInfo | URL, options?: RequestInit) => {
      const url = new URL(String(input), 'http://localhost')
      if (url.pathname === '/api/v1/manager/resources/') {
        return response({ count: 0, page: 1, page_size: 1, results: [] })
      }
      if (url.pathname === '/api/v1/manager/resources/5/') return response(RESOURCE)
      if (url.pathname === '/api/v1/manager/resources/5/schedule/') {
        if (options?.method === 'PUT') {
          const body = JSON.parse(String(options.body)) as { rules: ScheduleRule[] }
          puts.push(body)
          stored = body.rules
        }
        return response({ rules: stored })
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

  /** Функция, открывающая приложение по адресу расписания */
  async function renderApp(): Promise<void> {
    await act(async () => root.render(<App />))
  }

  /** Функция, находящая кнопку по видимому тексту */
  function button(text: string): HTMLButtonElement {
    const found = [...container.querySelectorAll('button')].find(
      (item) => item.textContent?.trim() === text,
    )
    if (!found) throw new Error(`Кнопка «${text}» не найдена`)
    return found
  }

  /** Функция, нажимающая на элемент внутри act */
  async function click(element: HTMLElement): Promise<void> {
    await act(async () => element.click())
  }

  /** Функция, вводящая время через событие пользовательского ввода */
  async function setTime(label: string, value: string): Promise<void> {
    const field = container.querySelector(`input[aria-label="${label}"]`) as HTMLInputElement
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, value)
      field.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }

  /** Функция, отправляющая форму расписания */
  async function submit(): Promise<void> {
    await act(async () =>
      container
        .querySelector('form')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })),
    )
  }

  it('сохраняет секунды в существующих интервалах', () => {
    const rules = [{ ...MONDAY, start_time: '09:00:15' }]
    expect(rulesFromWeek(weekFromRules(rules))).toEqual(rules)
  })

  it('не позволяет перезаписать расписание при неверном ответе', async () => {
    const normalFetch = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation((input, options) =>
      String(input).endsWith('/schedule/')
        ? Promise.resolve(response({}))
        : normalFetch(input, options),
    )
    await renderApp()
    expect(container.textContent).toContain('Не удалось открыть расписание')
    expect(container.querySelector('form')).toBeNull()
  })

  it('показывает сохранённое расписание и выходные дни', async () => {
    await renderApp()

    expect(container.querySelector('h1')?.textContent).toBe('Часы работы')
    expect(container.textContent).toContain('Аудитория 101')
    expect(container.textContent).toContain('Рабочих дней: 1 из 7.')
    const start = container.querySelector(
      'input[aria-label="Понедельник: начало, интервал 1"]',
    ) as HTMLInputElement
    expect(start.value).toBe('09:00')
    expect(container.querySelectorAll('.schedule-day--closed')).toHaveLength(6)
    expect(button('Сохранить расписание').disabled).toBe(true)
  })

  it('копирует понедельник на все дни и сохраняет неделю целиком', async () => {
    await renderApp()
    await click(
      container.querySelector('button[aria-label^="Скопировать расписание дня «Понедельник»"]')!,
    )

    expect(container.textContent).toContain('Рабочих дней: 7 из 7.')
    await submit()

    expect(puts).toHaveLength(1)
    expect((puts[0] as { rules: ScheduleRule[] }).rules).toHaveLength(7)
    expect(container.textContent).toContain('Расписание сохранено.')
    expect(button('Сохранить расписание').disabled).toBe(true)

    await act(async () => root.unmount())
    root = createRoot(container)
    await renderApp()
    expect(container.textContent).toContain('Рабочих дней: 7 из 7.')
  })

  it('не отправляет запрос, если начало позже окончания', async () => {
    await renderApp()
    await setTime('Понедельник: начало, интервал 1', '19:00')
    await submit()

    expect(puts).toHaveLength(0)
    expect(container.textContent).toContain('Начало должно быть раньше окончания.')
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('Исправьте ошибки')
  })

  it('отмечает день выходным, удаляет его правила и может вернуть изменения', async () => {
    await renderApp()
    const monday = container.querySelector(
      '.schedule-day input[type="checkbox"]',
    ) as HTMLInputElement
    await click(monday)

    expect(container.textContent).toContain('Ресурс можно бронировать круглосуточно')
    await click(button('Отменить изменения'))
    expect(container.textContent).toContain('Рабочих дней: 1 из 7.')

    await click(monday)
    await submit()
    expect(puts).toEqual([{ rules: [] }])
  })

  it('показывает понятную ошибку, если ресурс чужой', async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), 'http://localhost')
      if (url.pathname === '/api/v1/manager/resources/') {
        return response({ count: 0, page: 1, page_size: 1, results: [] })
      }
      return response({ code: 'PERMISSION_DENIED' }, 403)
    })
    await renderApp()

    expect(container.textContent).toContain('Не удалось открыть расписание')
    expect(container.textContent).toContain('Войдите в активный аккаунт поставщика ресурсов.')
    expect(puts).toHaveLength(0)
  })
})
