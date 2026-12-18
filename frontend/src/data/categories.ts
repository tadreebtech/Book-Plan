import type { Category, FeaturedCategory } from '../types'

export const FEATURED_CATEGORY: FeaturedCategory = {
  label: '01 / Университет',
  title: ['Аудитории и специальные', 'помещения'],
  text: ['Лекционные залы, лаборатории', 'и конференц-залы'],
}

export const CATEGORIES: Category[] = [
  {
    id: 'RESTAURANT_TABLE',
    label: '02 / Рестораны',
    title: 'Столики в ресторанах',
    text: 'Для деловой встречи или семейного ужина',
  },
  {
    id: 'HOTEL_ROOM',
    label: '03 / Отели',
    title: 'Номера в отелях',
    text: 'Для отдыха и командировок',
  },
]
