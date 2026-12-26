import auditoriumsImage from '../assets/catalog/auditoriums.jpg'
import restaurantsImage from '../assets/catalog/restaurants.jpg'
import hotelsImage from '../assets/catalog/hotels.jpg'
import type { CatalogCategory } from '../types'

export const CATALOG_CATEGORIES: CatalogCategory[] = [
  {
    id: 'UNIVERSITY_ROOM',
    title: 'Аудитории',
    description: 'Лекционные, семинарские и переговорные помещения университета',
    image: auditoriumsImage,
    imageAlt: 'Светлая аудитория с рядом столов и экраном',
  },
  {
    id: 'RESTAURANT_TABLE',
    title: 'Рестораны',
    description: 'Столики на выбранные дату и время посещения',
    image: restaurantsImage,
    imageAlt: 'Столик в ресторане с напитками и десертом',
  },
  {
    id: 'HOTEL_ROOM',
    title: 'Отели',
    description: 'Номера на выбранные даты проживания',
    image: hotelsImage,
    imageAlt: 'Отельный номер с двуспальной кроватью',
  },
]

export function catalogCategory(id: string | null) {
  return CATALOG_CATEGORIES.find((category) => category.id === id)
}
