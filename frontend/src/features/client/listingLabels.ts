import type { Listing } from '../../services/clientBookings'
import { resourcePrice } from '../manager/resourceTypes'

export function capacityLabel({ category, capacity }: Listing) {
  // После «до» нужен родительный падеж: единственное число только для 1, 21, 31…
  const single = capacity % 10 === 1 && capacity % 100 !== 11
  const noun =
    category === 'UNIVERSITY_ROOM'
      ? single
        ? 'участника'
        : 'участников'
      : single
        ? 'гостя'
        : 'гостей'
  // Неразрывные пробелы не дают разорвать фразу в узком диалоге.
  return `до\u00a0${capacity}\u00a0${noun}`
}

export function addressLabel(address: string) {
  return address || 'Адрес не указан'
}

export function priceLabel(price: Listing['price']) {
  if (price === null) return 'Цена не указана'
  return Number(price) === 0 ? 'Бесплатно' : `${resourcePrice(price)}\u00a0₽`
}
