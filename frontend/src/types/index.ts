import type { ResourceKind } from '../features/manager/resourceTypes'

export interface NavLink {
  label: string
  href: string
}

export interface Category {
  id: ResourceKind
  label: string
  title: string
  text: string
}

export interface FeaturedCategory {
  label: string
  title: string[]
  text: string[]
}

export interface BookingStep {
  id: string
  label: string
  title: string
  text: string
}

export interface ProviderStep {
  id: string
  num: string
  title: string
  text: string
}

export interface CatalogCategory {
  id: ResourceKind
  title: string
  description: string
  image: string
  imageAlt: string
}

export interface EventPlan {
  eyebrow: string
  title: string[]
  text: string
  planLabel: string
  planTitle: string
  planItems: string[]
  planNote: string
}
