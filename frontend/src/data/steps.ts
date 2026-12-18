import type { BookingStep } from '../types'

export const BOOKING_STEPS: BookingStep[] = [
  {
    id: 'find',
    label: 'Шаг 01',
    title: 'Найдите ресурс',
    text: 'Выберите категорию или найдите ресурс по названию. Проверьте вместимость.',
  },
  {
    id: 'request',
    label: 'Шаг 02',
    title: 'Выберите время',
    text: 'Укажите начало, окончание и число гостей. Время московское.',
  },
  {
    id: 'answer',
    label: 'Шаг 03',
    title: 'Забронируйте',
    text: 'Если время свободно, бронь сразу появится в разделе «Мои брони».',
  },
]
