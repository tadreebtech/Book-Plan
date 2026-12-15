/**
 * Catalog categories — the "Выберите, что хотите забронировать" screen.
 *
 * Images live in `src/assets/catalog/` and come from the design file
 * `Каталог/01 — Каталог — выбор категории.pdf`. They are static demo content;
 * a future backend can replace this list without changing the UI.
 */

import auditoriumsImage from '../assets/catalog/auditoriums.jpg'
import restaurantsImage from '../assets/catalog/restaurants.jpg'
import servicesImage from '../assets/catalog/services.svg'
import hotelsImage from '../assets/catalog/hotels.jpg'
import type { CatalogCategory } from '../types'

export const CATALOG_CATEGORIES: CatalogCategory[] = [
  {
    id: 'auditoriums',
    title: 'Аудитории',
    description: 'Лекционные, семинарские и переговорные помещения университета',
    image: auditoriumsImage,
    imageAlt: 'Светлая аудитория с рядом столов и экраном',
  },
  {
    id: 'restaurants',
    title: 'Рестораны',
    description: 'Столики на выбранные дату и время посещения',
    image: restaurantsImage,
    imageAlt: 'Столик в ресторане с напитками и десертом',
  },
  {
    id: 'services',
    title: 'Услуги',
    description: 'Консультации, экскурсии и другие сервисы на удобное время',
    image: servicesImage,
    imageAlt: 'Иллюстрация сервиса: монитор с пользователем',
  },
  {
    id: 'hotels',
    title: 'Отели',
    description: 'Номера на выбранные даты проживания',
    image: hotelsImage,
    imageAlt: 'Отельный номер с двуспальной кроватью',
  },
]
