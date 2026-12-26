import { screen, within } from '@testing-library/dom'
import userEvent from '@testing-library/user-event'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { destination } from '../features/auth/destination'
import { managerSession, response } from './apiFixtures'

const client = { id: 20, username: 'anna', role: 'CLIENT' } as const
const listing = {
  id: 5,
  title: 'Малый зал',
  address: 'Корпус М · улица Мира, 19 · 3 этаж',
  description: 'Светлый зал для семинаров.\n\nЕсть <b>кафедра</b>.',
  equipment: ['Проектор', 'Маркерная доска'],
  capacity: 8,
  category: 'UNIVERSITY_ROOM',
  price: '1200.50',
}
const booking = {
  id: 9,
  resource: 5,
  resource_name: listing.title,
  resource_kind: listing.category,
  start_at: '2099-12-10T07:00:00Z',
  end_at: '2099-12-10T09:00:00Z',
  guests: 2,
  status: 'CONFIRMED',
  created_at: '2026-10-10T01:00:00Z',
  updated_at: '2026-10-10T01:00:00Z',
}

describe('Сценарии клиента и поставщика', () => {
  let container: HTMLDivElement
  let root: ReturnType<typeof createRoot>
  const api = vi.fn<typeof fetch>()
  let user: ReturnType<typeof userEvent.setup>

  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    user = userEvent.setup()
    vi.stubGlobal('fetch', api)
    api.mockImplementation(async (input) => {
      const url = new URL(String(input), location.origin)
      if (url.pathname === '/api/v1/auth/session/') return response({ user: client })
      if (url.pathname === '/api/v1/listings/')
        return response({ count: 1, page: 1, page_size: 12, results: [listing] })
      if (url.pathname === '/api/v1/bookings/') return response([booking])
      return response({}, 404)
    })
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    container.remove()
    window.history.replaceState({}, '', '/')
    document.cookie = 'csrftoken=; Max-Age=0; path=/'
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    api.mockReset()
  })

  async function render(path: string, guest = false) {
    window.history.replaceState({}, '', path)
    if (guest) api.mockResolvedValueOnce(response({ user: null }))
    await act(async () => root.render(<App />))
  }

  async function click(name: string) {
    await act(async () => user.click(screen.getByRole('button', { name })))
  }
  async function enter(label: string, value: string) {
    const field = screen.getByLabelText(label) as HTMLInputElement
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, value)
      field.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }

  it('входит с CSRF и возвращается к поиску после исправления пароля', async () => {
    await render('/#login?next=%23catalog%3Fsearch%3D101', true)
    expect(
      container.querySelector('.header-actions a[href^="#register"]')?.getAttribute('href'),
    ).toBe('#register?next=%23catalog%3Fsearch%3D101')
    document.cookie = 'csrftoken=before; path=/'
    await enter('Логин', 'anna')
    await enter('Пароль', ' wrong ')
    api.mockResolvedValueOnce(response({ code: 'UNAUTHORIZED' }, 403))
    await click('Войти')
    expect(screen.getByRole('alert').textContent).toContain('Проверьте логин')
    expect(api.mock.lastCall?.[0]).toBe('/api/v1/auth/login/')
    const options = api.mock.lastCall?.[1]
    expect(new Headers(options?.headers).get('X-CSRFToken')).toBe('before')
    expect(JSON.parse(String(options?.body))).toEqual({ username: 'anna', password: ' wrong ' })
    await enter('Пароль', 'correct')
    api.mockResolvedValueOnce(response({ user: client }))
    await click('Войти')
    expect(window.location.hash).toBe('#catalog?search=101')
    expect(container.querySelector('.header-actions a[href="#my-bookings"]')).not.toBeNull()
  })

  it('проверяет повтор пароля и регистрирует клиента без передачи роли', async () => {
    await render('/#register', true)
    await enter('Имя', 'Анна')
    await enter('Логин', 'anna')
    await enter('Электронная почта', 'anna@example.org')
    await enter('Пароль', 'winter-star-42')
    await enter('Повторите пароль', 'different')
    await click('Создать аккаунт')
    expect(screen.getByRole('alert').textContent).toContain('Пароли не совпадают')
    expect(api).toHaveBeenCalledTimes(1)
    await enter('Повторите пароль', 'winter-star-42')
    api.mockResolvedValueOnce(response({ user: client }, 201))
    await click('Создать аккаунт')
    const call = api.mock.calls.find(([url]) => url === '/api/v1/auth/register/')!
    expect(JSON.parse(String(call[1]?.body))).toEqual({
      username: 'anna',
      email: 'anna@example.org',
      first_name: 'Анна',
      last_name: '',
      password: 'winter-star-42',
      password_confirm: 'winter-star-42',
    })
    expect(window.location.hash).toBe('#catalog')
  })

  it('оставляет только локальные адреса и учитывает роль пользователя', () => {
    expect(destination('//other.example', client)).toBe('#catalog')
    expect(destination('/manager/resources', client)).toBe('#catalog')
    expect(destination('https://other.example', managerSession.user)).toBe('/manager/resources')
    expect(destination('/manager/resources/5/schedule', managerSession.user)).toBe(
      '/manager/resources/5/schedule',
    )
  })

  it('сохраняет фильтр категории при поиске и передаёт его в API', async () => {
    await render('/#catalog?category=UNIVERSITY_ROOM')
    await enter('Поиск', 'Малый зал')
    await click('Найти')
    expect(new URLSearchParams(location.hash.split('?')[1]).get('search')).toBe('Малый зал')
    const url = new URL(String(api.mock.lastCall?.[0]), location.origin)
    expect(url.searchParams.get('category')).toBe('UNIVERSITY_ROOM')
    expect(url.searchParams.get('search')).toBe('Малый зал')
  })

  it('показывает заголовок категории и ссылку назад только в выбранной категории', async () => {
    await render('/#catalog?category=UNIVERSITY_ROOM')
    const main = within(container.querySelector('main')!)
    expect(main.getByRole('heading', { level: 1 }).textContent).toBe('Аудитории')
    expect(main.getByText(/переговорные помещения/)).toBeTruthy()
    expect(main.getByRole('link', { name: 'Каталог' }).getAttribute('href')).toBe('#catalog')
    expect(main.getByRole('heading', { level: 2 }).textContent).toBe('Доступные варианты')
    expect(main.getByRole('heading', { level: 3 }).textContent).toBe('Малый зал')
    expect(main.queryByText('Помещение университета')).toBeNull()

    await act(async () => {
      window.history.replaceState({}, '', '/#catalog?category=OTHER')
      window.dispatchEvent(new Event('hashchange'))
    })
    const mixed = within(container.querySelector('main')!)
    expect(mixed.getByRole('heading', { level: 1 }).textContent).toBe('Место для ваших планов')
    expect(mixed.queryByRole('link', { name: 'Каталог' })).toBeNull()
    expect(mixed.getByText('Ищите по названию и описанию или выберите категорию.')).toBeTruthy()
    expect(mixed.getByText('Помещение университета')).toBeTruthy()
  })

  it('раскрывает фильтры и сохраняет категорию при поиске с закрытой панелью', async () => {
    await render('/#catalog')
    const toggle = screen.getByRole('button', { name: 'Фильтры' })
    const panel = document.getElementById(toggle.getAttribute('aria-controls')!)!
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(panel.hidden).toBe(true)
    expect(screen.queryByRole('combobox', { name: 'Категория' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Сбросить' })).toBeNull()

    await click('Фильтры')
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(panel.hidden).toBe(false)
    await act(async () =>
      user.selectOptions(screen.getByRole('combobox', { name: 'Категория' }), 'HOTEL_ROOM'),
    )
    await click('Применить')
    expect(location.hash).toBe('#catalog?category=HOTEL_ROOM')

    // После перехода панель снова закрыта, а Enter отправляет поиск вместе с категорией.
    expect(screen.getByRole('button', { name: 'Фильтры', expanded: false })).toBeTruthy()
    await act(async () => user.type(screen.getByLabelText('Поиск'), 'Нева{Enter}'))
    const filters = new URLSearchParams(location.hash.split('?')[1])
    expect(Object.fromEntries(filters)).toEqual({ category: 'HOTEL_ROOM', search: 'Нева' })
    await click('Фильтры')
    expect(screen.getByRole('link', { name: 'Сбросить' }).getAttribute('href')).toBe('#catalog')
  })

  const dialogTitle = () => screen.getByRole('dialog').querySelector('h2')

  it('открывает по «Подробнее» сведения о ресурсе и поясняет часовой пояс дат', async () => {
    await render('/#catalog')
    await click('Подробнее: «Малый зал»')
    const dialog = within(screen.getByRole('dialog', { name: 'Малый зал' }))
    expect(dialog.getByText('Помещение университета')).toBeTruthy()
    expect(dialog.getByText(listing.address)).toBeTruthy()
    expect(dialog.getAllByRole('heading', { level: 3 }).map((node) => node.textContent)).toEqual([
      'О ресурсе',
      'Условия',
      'Выберите время',
    ])
    // Переносы строк сохраняются, а разметка из текста поставщика остаётся текстом.
    const description = screen.getByRole('dialog').querySelector('.booking-dialog__description')!
    expect(description.textContent).toBe(listing.description)
    expect(description.querySelector('b')).toBeNull()
    expect(description.nextElementSibling?.textContent).toBe(
      'до\u00a08\u00a0участников · Проектор · Маркерная доска',
    )
    expect(screen.getByRole('dialog').querySelector('.price-tag')?.textContent).toBe(
      '1\u00a0200,50\u00a0₽',
    )
    expect(dialog.getByText(/графика работы и вместимости/)).toBeTruthy()
    expect(dialog.getByText(/в разделе «Мои брони»/)).toBeTruthy()
    for (const label of ['Начало', 'Окончание']) {
      const id = screen.getByLabelText(label).getAttribute('aria-describedby')!
      expect(document.getElementById(id)?.textContent).toBe('Московское время')
    }
    expect(document.activeElement).toBe(dialogTitle())
    expect(dialogTitle()?.tabIndex).toBe(-1)
  })

  it('показывает на карточке и в диалоге, что сведения не заполнены', async () => {
    const empty = { ...listing, address: '', description: '', equipment: [] }
    api
      .mockResolvedValueOnce(response({ user: client }))
      .mockResolvedValueOnce(response({ count: 1, page: 1, page_size: 12, results: [empty] }))
    await render('/#catalog')
    const card = container.querySelector('.catalog-card')!
    expect(card.querySelector('h3')?.nextElementSibling?.textContent).toBe('Адрес не указан')
    expect(card.querySelectorAll('a, button')).toHaveLength(1)

    await click('Подробнее: «Малый зал»')
    const dialog = within(screen.getByRole('dialog'))
    expect(dialog.getByText('Адрес не указан')).toBeTruthy()
    const placeholder = dialog.getByText('Описание пока не добавлено.')
    expect(placeholder.className).toBe('')
    expect(placeholder.nextElementSibling?.textContent).toBe('до\u00a08\u00a0участников')
  })

  it('закрывает диалог крестиком, кнопкой «Отмена» и по Esc и возвращает фокус', async () => {
    await render('/#catalog')
    const opener = screen.getByRole('button', { name: 'Подробнее: «Малый зал»' })
    for (const name of ['Закрыть', 'Отмена']) {
      await click('Подробнее: «Малый зал»')
      await click(name)
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(document.activeElement).toBe(opener)
    }

    await click('Подробнее: «Малый зал»')
    await act(async () => {
      screen.getByRole('dialog').dispatchEvent(new Event('cancel', { cancelable: true }))
    })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(opener)
  })

  it('не даёт закрыть идущее бронирование и переводит фокус на подтверждение', async () => {
    await render('/#catalog')
    await click('Подробнее: «Малый зал»')
    await enter('Начало', '2099-12-10T10:00')
    await enter('Окончание', '2099-12-10T12:00')
    let finish!: (value: Response) => void
    api.mockReturnValueOnce(new Promise<Response>((resolve) => (finish = resolve)))
    await click('Забронировать')
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Закрыть' }).disabled).toBe(true)

    await act(async () => finish(response({ ...booking, guests: 1 }, 201)))

    expect(screen.getByRole('dialog', { name: 'Бронирование подтверждено' })).toBeTruthy()
    expect(document.activeElement).toBe(dialogTitle())
    // На подтверждении остаётся только обычная кнопка «Закрыть», без крестика.
    expect(screen.getByRole('button', { name: 'Закрыть' }).textContent).toBe('Закрыть')
  })

  it('не меняет фокус и кнопки в диалоге отмены брони', async () => {
    await render('/#my-bookings')
    await click('Отменить бронь №9')
    expect(document.activeElement?.textContent).toBe('Вернуться')
    expect(dialogTitle()?.hasAttribute('tabindex')).toBe(false)
    expect(screen.queryByRole('button', { name: 'Закрыть' })).toBeNull()
  })

  it('показывает ошибку, повтор и пустой результат вместо старого списка', async () => {
    api.mockResolvedValueOnce(response({ user: client })).mockResolvedValueOnce(response({}, 500))
    await render('/#catalog')
    expect(screen.getByRole('alert').textContent).toContain('Не удалось загрузить каталог')
    api.mockResolvedValueOnce(response({ count: 0, results: [], page: 1, page_size: 12 }))
    await click('Повторить')
    expect(screen.getByRole('status').textContent).toContain('Ничего не найдено')
  })

  it('при пустом поиске предлагает изменить запрос или категорию', async () => {
    api
      .mockResolvedValueOnce(response({ user: client }))
      .mockResolvedValueOnce(response({ count: 0, results: [], page: 1, page_size: 12 }))
    await render('/#catalog?search=abc')
    expect(screen.getByRole('status').textContent).toBe(
      'Ничего не найдено. Попробуйте изменить запрос или категорию.',
    )
  })

  it('обновляет пустой каталог без перезагрузки страницы', async () => {
    api
      .mockResolvedValueOnce(response({ user: client }))
      .mockResolvedValueOnce(response({ count: 0, results: [], page: 1, page_size: 12 }))
    await render('/#catalog')
    expect(screen.queryByText('Сбросить фильтры')).toBeNull()
    await click('Обновить каталог')
    expect(screen.getByText('Малый зал')).toBeTruthy()
  })

  it('сохраняет фильтр при возврате с исчезнувшей страницы', async () => {
    api
      .mockResolvedValueOnce(response({ user: client }))
      .mockResolvedValueOnce(response({ count: 1, results: [], page: 2, page_size: 12 }))
    await render('/#catalog?search=101&page=2')
    const first = screen.getByRole('link', { name: 'К первой странице' })
    expect(first.getAttribute('href')).toBe('#catalog?search=101&page=1')
  })

  it('скрывает данные после выхода в другой вкладке и проверяет сессию на сервере', async () => {
    const channel = { onmessage: () => {}, close: vi.fn(), postMessage: vi.fn() }
    vi.stubGlobal(
      'BroadcastChannel',
      class {
        constructor() {
          return channel
        }
      },
    )
    await render('/#my-bookings')
    expect(screen.getByText(/№9 · Малый зал/)).toBeTruthy()
    api.mockResolvedValueOnce(response({ user: null }))
    await act(async () => channel.onmessage())
    expect(api.mock.lastCall?.[0]).toBe('/api/v1/auth/session/')
    expect(container.querySelector('.bcard')).toBeNull()
    expect(screen.getByText('Вход в аккаунт')).toBeTruthy()
  })

  it('проверяет вместимость, сохраняет форму при конфликте и показывает подтверждение', async () => {
    await render('/#catalog')
    await click('Подробнее: «Малый зал»')
    await enter('Начало', '2099-12-10T10:00')
    await enter('Окончание', '2099-12-10T12:00')
    await enter('Гостей (до 8)', '9')
    await click('Забронировать')
    expect(screen.getByRole('alert').textContent).toContain('от 1 до 8')
    expect(api).toHaveBeenCalledTimes(2)
    await enter('Гостей (до 8)', '2')
    api.mockResolvedValueOnce(response({ code: 'BOOKING_CONFLICT' }, 409))
    await click('Забронировать')
    expect(screen.getByRole('alert').textContent).toContain('занято')
    expect((screen.getByLabelText('Начало') as HTMLInputElement).value).toBe('2099-12-10T10:00')
    expect(JSON.parse(String(api.mock.lastCall?.[1]?.body))).toEqual({
      resource: 5,
      guests: 2,
      start_at: '2099-12-10T07:00:00.000Z',
      end_at: '2099-12-10T09:00:00.000Z',
    })
    api.mockResolvedValueOnce(response(booking, 201))
    await click('Забронировать')
    expect(screen.getByRole('dialog', { name: 'Бронирование подтверждено' }).textContent).toContain(
      'Бронь №9',
    )
  })

  it('отменяет только после подтверждения и перечитывает список клиента', async () => {
    await render('/#my-bookings')
    await click('Отменить бронь №9')
    await click('Вернуться')
    expect(api).toHaveBeenCalledTimes(2)
    await click('Отменить бронь №9')
    const cancelled = { ...booking, status: 'CANCELLED' }
    api.mockResolvedValueOnce(response(cancelled)).mockResolvedValueOnce(response([cancelled]))
    await click('Подтвердить отмену')
    expect(api.mock.calls[2][0]).toBe('/api/v1/bookings/9/cancel/')
    expect(api.mock.calls[2][1]?.method).toBe('POST')
    expect(screen.getByText('Отменено')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Отменить бронь №9' })).toBeNull()
    await click('Подтверждённые')
    expect(screen.getByText('Нет подходящих бронирований')).toBeTruthy()
  })

  it('сохраняет фильтр после отмены последней подтверждённой брони', async () => {
    await render('/#my-bookings')
    await click('Подтверждённые')
    await click('Отменить бронь №9')
    const cancelled = { ...booking, status: 'CANCELLED' }
    api.mockResolvedValueOnce(response(cancelled)).mockResolvedValueOnce(response([cancelled]))
    await click('Подтвердить отмену')
    expect(screen.getByRole('button', { name: 'Подтверждённые', pressed: true })).toBeTruthy()
    expect(screen.getByText('Нет подходящих бронирований')).toBeTruthy()
    await click('Все брони')
    expect(screen.getByText('Отменено')).toBeTruthy()
  })

  it('скрывает список и предлагает вход при истечении сессии', async () => {
    api
      .mockResolvedValueOnce(response({ user: client }))
      .mockResolvedValueOnce(response({ code: 'UNAUTHORIZED' }, 403))
    await render('/#my-bookings')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Вход в аккаунт')
    expect(container.querySelector('.bcard')).toBeNull()
  })

  it('показывает менеджеру переход в кабинет и сохраняет интерфейс при ошибке выхода', async () => {
    api.mockResolvedValueOnce(response(managerSession))
    await render('/#catalog')
    const header = within(container.querySelector('header')!)
    expect(header.getByRole('link', { name: 'Кабинет поставщика' }).getAttribute('href')).toBe(
      '/manager/resources',
    )
    api.mockResolvedValueOnce(response({}, 500))
    await click('Выйти')
    expect(api.mock.lastCall?.[0]).toBe('/api/v1/auth/logout/')
    expect(screen.getByRole('alert').textContent).toContain('Не удалось выйти')
    expect(header.getByRole('button', { name: 'Выйти' })).toBeTruthy()
  })
})
