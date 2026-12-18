import type { NavLink } from '../types'

export const NAV_LINKS: NavLink[] = [
  { label: 'Каталог', href: '#catalog' },
  { label: 'Категории', href: '#categories' },
  { label: 'Как забронировать', href: '#how' },
  { label: 'Возможности', href: '#bookings' },
  { label: 'Поставщикам', href: '#providers' },
]

export const FOOTER_LINKS = NAV_LINKS.filter(({ href }) => href !== '#bookings')
