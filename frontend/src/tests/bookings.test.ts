import { afterEach, describe, it, expect, vi } from 'vitest'
import {
  createBooking,
  cancelBooking,
  myBookings,
  searchListings,
} from '../services/clientBookings'
import { response } from './apiFixtures'

afterEach(() => {
  vi.unstubAllGlobals()
  document.cookie = 'csrftoken=; Max-Age=0; path=/'
})

describe('Клиентский API', () => {
  it('передаёт категорию, поиск и страницу без посторонних параметров', async () => {
    const request = vi
      .fn()
      .mockResolvedValue(response({ count: 0, results: [], page: 2, page_size: 12 }))
    vi.stubGlobal('fetch', request)
    await searchListings(
      new URLSearchParams({ category: 'HOTEL_ROOM', search: '  A & B  ', page: '2', manager: '9' }),
      new AbortController().signal,
    )
    const url = new URL(request.mock.calls[0][0], location.origin)
    expect(url.pathname).toBe('/api/v1/listings/')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      category: 'HOTEL_ROOM',
      search: 'A & B',
      page: '2',
      page_size: '12',
    })
  })
  it('читает новый CSRF из cookie для каждой операции', async () => {
    const request = vi
      .fn()
      .mockImplementation(async () => response({ code: 'BOOKING_CONFLICT' }, 409))
    vi.stubGlobal('fetch', request)
    for (const token of ['before', 'after']) {
      document.cookie = 'csrftoken=' + token + '; path=/'
      await expect(cancelBooking(3)).rejects.toMatchObject({
        status: 409,
        code: 'BOOKING_CONFLICT',
      })
      expect(request.mock.lastCall?.[1].headers.get('X-CSRFToken')).toBe(token)
      expect(request.mock.lastCall?.[1].credentials).toBe('same-origin')
    }
  })
  it('не принимает некорректную страницу каталога', async () => {
    vi.stubGlobal('fetch', async () =>
      response({ page: 1, page_size: 12, count: 1, results: [{ id: 7, category: 'OTHER' }] }),
    )
    await expect(
      searchListings(new URLSearchParams(), new AbortController().signal),
    ).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  })
  it('принимает цену только как десятичную строку или null', async () => {
    const listing = {
      id: 7,
      title: 'Зал',
      address: '',
      description: '',
      equipment: [],
      category: 'UNIVERSITY_ROOM',
      capacity: 8,
    }
    const search = (price: unknown) => {
      vi.stubGlobal('fetch', async () =>
        response({ page: 1, page_size: 12, count: 1, results: [{ ...listing, price }] }),
      )
      return searchListings(new URLSearchParams(), new AbortController().signal)
    }
    for (const price of [null, '0.00', '1200.50'])
      await expect(search(price)).resolves.toMatchObject({ results: [{ price }] })
    for (const price of [undefined, 1200.5, '', '-1.00', '1,50', '1.005'])
      await expect(search(price)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  })
  it.each([
    ['address', ['', 'Корпус М'], [undefined, null, 5, ['Корпус М']]],
    ['description', ['', 'Две\nстроки'], [undefined, null, 5, ['Текст']]],
    ['equipment', [[], ['Проектор', 'Доска']], [undefined, null, 'Проектор', [5], ['Доска', null]]],
  ])('проверяет поле ресурса %s в ответе каталога', async (field, accepted, rejected) => {
    const listing = {
      id: 7,
      title: 'Зал',
      address: '',
      description: '',
      equipment: [],
      category: 'UNIVERSITY_ROOM',
      capacity: 8,
      price: null,
    }
    const search = (value: unknown) => {
      vi.stubGlobal('fetch', async () =>
        response({ page: 1, page_size: 12, count: 1, results: [{ ...listing, [field]: value }] }),
      )
      return searchListings(new URLSearchParams(), new AbortController().signal)
    }
    for (const value of accepted)
      await expect(search(value)).resolves.toMatchObject({ results: [{ [field]: value }] })
    for (const value of rejected)
      await expect(search(value)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  })
  it('не подменяет ошибочный список броней пустым', async () => {
    vi.stubGlobal('fetch', async () => response([{}]))
    await expect(myBookings(new AbortController().signal)).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    })
  })
  it('не подтверждает создание или отмену по некорректному ответу', async () => {
    vi.stubGlobal('fetch', async () => response({ id: 42 }))
    await expect(
      createBooking({ resource: 5, start_at: '', end_at: '', guests: 1 }),
    ).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
    await expect(cancelBooking(42)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  })
})
