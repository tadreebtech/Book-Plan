import type { ResourceKind } from '../features/manager/resourceTypes'

/** A navigation link; `href` points to an in-page anchor (`#section-id`). */
export interface NavLink {
  label: string
  href: string
}

/** Secondary category card. */
export interface Category {
  id: ResourceKind
  label: string
  title: string
  text: string
}

/** Featured category card; its copy is split into design lines. */
export interface FeaturedCategory {
  label: string
  title: string[]
  text: string[]
}

/** One step of the "Как забронировать" flow. */
export interface BookingStep {
  id: string
  label: string
  title: string
  text: string
}

/** One row of the "Поставщикам" list. */
export interface ProviderStep {
  id: string
  num: string
  title: string
  text: string
}

/** A category card on the catalog page. */
export interface CatalogCategory {
  id: ResourceKind
  title: string
  description: string
  /** Imported image URL from src/assets/catalog. */
  image: string
  /** Accessible alternative text for the image. */
  imageAlt: string
}

/** "Для мероприятий" callout and its plan preview card. */
export interface EventPlan {
  eyebrow: string
  title: string[]
  text: string
  planLabel: string
  planTitle: string
  planItems: string[]
  planNote: string
}
