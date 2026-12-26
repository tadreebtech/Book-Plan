import { describe, expect, it } from 'vitest'
import { capacityLabel, priceLabel } from '../features/client/listingLabels'
import type { Listing } from '../services/clientBookings'

const listing: Listing = {
  id: 1,
  title: 'Зал',
  address: '',
  description: '',
  equipment: [],
  category: 'UNIVERSITY_ROOM',
  capacity: 1,
  price: null,
}

describe('Подписи карточки ресурса', () => {
  it.each([
    [1, 'участника', 'гостя'],
    [2, 'участников', 'гостей'],
    [4, 'участников', 'гостей'],
    [11, 'участников', 'гостей'],
    [21, 'участника', 'гостя'],
    [40, 'участников', 'гостей'],
    [111, 'участников', 'гостей'],
    [121, 'участника', 'гостя'],
  ])('склоняет вместимость %i после «до»', (capacity, participants, guests) => {
    expect(capacityLabel({ ...listing, capacity })).toBe(`до\u00a0${capacity}\u00a0${participants}`)
    for (const category of ['RESTAURANT_TABLE', 'HOTEL_ROOM'] as const)
      expect(capacityLabel({ ...listing, category, capacity })).toBe(
        `до\u00a0${capacity}\u00a0${guests}`,
      )
  })

  it('различает бесплатную, неизвестную и платную цену', () => {
    expect(priceLabel('0.00')).toBe('Бесплатно')
    expect(priceLabel('0')).toBe('Бесплатно')
    expect(priceLabel(null)).toBe('Цена не указана')
    expect(priceLabel('1200.50')).toBe('1\u00a0200,50\u00a0₽')
  })
})
