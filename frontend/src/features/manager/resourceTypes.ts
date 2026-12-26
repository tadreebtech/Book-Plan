export type ResourceKind = 'UNIVERSITY_ROOM' | 'RESTAURANT_TABLE' | 'HOTEL_ROOM'
type ModerationStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'HIDDEN'

export interface ManagerResource {
  id: number
  name: string
  address: string
  description: string
  kind: ResourceKind
  category: number | null
  category_name?: string | null
  price: string | null
  capacity: number
  manager: number
  is_active: boolean
  status: 'ACTIVE' | 'ARCHIVED'
  moderation_status: ModerationStatus
  rejection_reason: string
  created_at: string
  updated_at: string
}

export interface ResourceInput {
  kind: ResourceKind
  name: string
  address?: string
  description?: string
  category: number
  price: string
  capacity: number
}

export const RESOURCE_KIND_LABELS: Record<ResourceKind, string> = {
  UNIVERSITY_ROOM: 'Помещение университета',
  RESTAURANT_TABLE: 'Столик ресторана',
  HOTEL_ROOM: 'Номер отеля',
}

export const MODERATION_LABELS: Record<ModerationStatus, string> = {
  PENDING: 'На модерации',
  APPROVED: 'Одобрен',
  REJECTED: 'Отклонён',
  HIDDEN: 'Скрыт модератором',
}

/** Функция, проверяющая цену в ответе API: десятичная строка или null */
export function isPrice(value: unknown): value is string | null {
  return value === null || (typeof value === 'string' && /^\d+(?:\.\d{1,2})?$/.test(value))
}

/** Функция, форматирующая цену без предположения о валюте ресурса */
export function resourcePrice(price: string | null): string {
  return price === null
    ? 'Не указана'
    : new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(
        Number(price),
      )
}

/** Функция, определяющая видимый статус с учётом архива и доступности */
export function resourceVisibility(resource: ManagerResource): 'active' | 'hidden' | 'archived' {
  if (resource.status === 'ARCHIVED') return 'archived'
  return resource.is_active ? 'active' : 'hidden'
}

export const VISIBILITY_LABELS = { active: 'Активен', hidden: 'Скрыт', archived: 'В архиве' }
