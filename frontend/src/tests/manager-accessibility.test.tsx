import { screen, within } from '@testing-library/dom'
import userEvent from '@testing-library/user-event'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import type { ManagerResource } from '../features/manager/resourceTypes'
import { categoryOptions, managerSession, response } from './apiFixtures'

const table: ManagerResource = {
  id: 5,
  name: 'Столик у окна',
  kind: 'RESTAURANT_TABLE',
  category: 1,
  price: '500.00',
  capacity: 4,
  manager: managerSession.user.id,
  is_active: true,
  status: 'ACTIVE',
  moderation_status: 'APPROVED',
  rejection_reason: '',
  created_at: '2026-12-11T10:00:00Z',
  updated_at: '2026-12-11T10:00:00Z',
}

const resources = '/api/v1/manager/resources/'
const schedule = resources + '5/schedule/'
const monday = { weekday: 0, start_time: '09:00:00', end_time: '18:00:00' }
const tuesday = { ...monday, weekday: 1 }

describe('Доступ к ресурсам и работа с клавиатуры TG-152', () => {
  let root: ReturnType<typeof createRoot>
  let container: HTMLDivElement
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockImplementation(async (input, options) => {
      const path = new URL(String(input), location.origin).pathname
      if (path === '/api/v1/manager/categories/') return categoryOptions()
      if (path === '/api/v1/auth/session/') return response(managerSession)
      if (path === resources)
        return response({ count: 1, page: 1, page_size: 100, results: [table] })
      if (path === resources + '5/') return response(table)
      if (path === schedule) {
        return response(
          options?.method === 'PUT'
            ? JSON.parse(String(options.body))
            : { rules: [monday, tuesday] },
        )
      }
      if (path === resources + '12/schedule/') return response({ code: 'ACCESS_DENIED' }, 403)
      if (path === resources + '12/') return response({ code: 'NOT_FOUND' }, 404)
      throw new Error('Неожиданный запрос ' + path)
    })
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    container.remove()
    window.history.replaceState({}, '', '/')
    vi.unstubAllGlobals()
    fetchMock.mockReset()
  })

  async function render(path: string) {
    window.history.replaceState({}, '', '/manager/resources' + path)
    await act(async () => root.render(<App />))
    return userEvent.setup()
  }

  it('ставит ссылку перехода к содержимому первой и называет действия по ресурсу', async () => {
    const user = await render('')
    await user.tab()
    const skip = screen.getByRole('link', { name: 'Перейти к содержимому' })
    expect(document.activeElement).toBe(skip)
    const main = screen.getByRole('main')
    expect(skip.getAttribute('href')).toBe('#' + main.id)
    expect(main.getAttribute('tabindex')).toBe('-1')
    const nav = screen.getByRole('navigation', { name: 'Кабинет поставщика' })
    expect(within(nav).getByRole('link', { current: 'page' }).textContent).toBe('Мои ресурсы')
    expect(within(main).getByRole('heading', { level: 1 }).textContent).toBe('Мои ресурсы')
    const card = within(main).getByRole('article', { name: table.name })
    expect(
      within(card)
        .getByRole('link', { name: 'Редактировать «Столик у окна»' })
        .getAttribute('href'),
    ).toBe('/manager/resources/5/edit')
    expect(
      within(card).getByRole('link', { name: 'Часы работы «Столик у окна»' }).getAttribute('href'),
    ).toBe('/manager/resources/5/schedule')
  })

  it.each(['edit', 'schedule'])(
    'не открывает управление чужим номером по прямой ссылке /12/%s',
    async (action) => {
      await render('/12/' + action)
      expect(fetchMock).toHaveBeenCalledWith(resources + '12/', expect.anything())
      if (action === 'schedule')
        expect(fetchMock).toHaveBeenCalledWith(resources + '12/schedule/', expect.anything())
      const error = screen.getByRole('alert')
      expect(error.textContent).toMatch(/недоступен|Не удалось открыть расписание/)
      expect(within(error).getByRole('link').getAttribute('href')).toBe('/manager/resources')
      expect(container.querySelector('form, input, select, textarea')).toBeNull()
      expect(
        fetchMock.mock.calls.every(([, options]) => (options?.method ?? 'GET') === 'GET'),
      ).toBe(true)
    },
  )

  it('возвращает фокус к первому неверному полю и связывает его с текстом ошибки', async () => {
    const user = await render('/new')
    const submit = screen.getByRole('button', { name: 'Создать ресурс' })
    submit.focus()
    await act(async () => user.keyboard('{Enter}'))
    const name = screen.getByRole('textbox', {
      name: 'Название ресурса',
      description: /Укажите название/,
    })
    expect(document.activeElement).toBe(name)
    expect(name.getAttribute('aria-invalid')).toBe('true')
    expect(
      screen.getAllByRole('alert').some((alert) => alert.textContent?.includes('Укажите название')),
    ).toBe(true)
    expect(fetchMock.mock.calls.some(([, options]) => options?.method === 'POST')).toBe(false)
  })

  it('позволяет закрыть понедельник с клавиатуры и объявляет об успешном сохранении', async () => {
    const user = await render('/5/schedule')
    const toggle = screen.getByRole('checkbox', { name: 'Понедельник', checked: true })
    toggle.focus()
    await act(async () => user.keyboard(' '))
    expect(screen.getByRole('checkbox', { name: 'Понедельник', checked: false })).toBe(toggle)
    expect(screen.queryByLabelText('Понедельник: начало, интервал 1')).toBeNull()
    expect(screen.getByLabelText('Вторник: начало, интервал 1')).toBeTruthy()
    screen.getByRole('button', { name: 'Сохранить расписание' }).focus()
    await act(async () => user.keyboard('{Enter}'))
    expect(fetchMock).toHaveBeenCalledWith(
      schedule,
      expect.objectContaining({ method: 'PUT', body: JSON.stringify({ rules: [tuesday] }) }),
    )
    expect(screen.getByRole('status').textContent).toContain('Расписание сохранено')
  })
})
