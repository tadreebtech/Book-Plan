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

describe('Клиентский API TG-180', () => {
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
