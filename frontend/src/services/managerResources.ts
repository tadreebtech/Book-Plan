import {
  isPrice,
  MODERATION_LABELS,
  RESOURCE_KIND_LABELS,
  type ManagerResource,
  type ResourceInput,
} from '../features/manager/resourceTypes'
import { ApiError, apiAllPages, apiRequest } from './api'

function validResource(item: ManagerResource): boolean {
  return (
    Number.isSafeInteger(item?.id) &&
    item.id > 0 &&
    typeof item.name === 'string' &&
    item.name.trim().length > 0 &&
    typeof item.address === 'string' &&
    typeof item.description === 'string' &&
    typeof item.kind === 'string' &&
    Object.hasOwn(RESOURCE_KIND_LABELS, item.kind) &&
    typeof item.moderation_status === 'string' &&
    typeof item.rejection_reason === 'string' &&
    Object.hasOwn(MODERATION_LABELS, item.moderation_status) &&
    (item.status === 'ACTIVE' || item.status === 'ARCHIVED') &&
    typeof item.is_active === 'boolean' &&
    Number.isSafeInteger(item.capacity) &&
    item.capacity > 0 &&
    (item.category === null || (Number.isSafeInteger(item.category) && item.category > 0)) &&
    (item.category_name == null || typeof item.category_name === 'string') &&
    isPrice(item.price)
  )
}

const resourcePath = '/manager/resources/'

async function requestResource(id: number | null, options: RequestInit) {
  const path = id === null ? resourcePath : `${resourcePath}${id}/`
  const item = await apiRequest<ManagerResource>(path, options)
  if (!validResource(item) || (id !== null && item.id !== id))
    throw new ApiError(id === null ? 201 : 200, 'INVALID_RESPONSE')
  return item
}

/** Функция, получающая только ресурсы текущего менеджера без параметра чужого владельца */
export async function managerResources(signal?: AbortSignal): Promise<ManagerResource[]> {
  const items = await apiAllPages<ManagerResource>(resourcePath, signal)
  if (!items.every(validResource)) throw new ApiError(200, 'INVALID_RESPONSE')
  return items
}

/** Функция, скрывающая собственный ресурс с сохранением истории бронирований */
export function hideManagerResource(id: number): Promise<void> {
  return apiRequest<void>(`${resourcePath}${id}/`, { method: 'DELETE' })
}

/** Функция, получающая карточку собственного ресурса по защищённому адресу */
export function managerResource(id: number, signal?: AbortSignal): Promise<ManagerResource> {
  return requestResource(id, { signal })
}

/** Функция, создающая ресурс текущего поставщика с редактируемыми полями */
export function createManagerResource(
  input: ResourceInput,
  signal?: AbortSignal,
): Promise<ManagerResource> {
  return requestResource(null, {
    method: 'POST',
    body: JSON.stringify(input),
    signal,
  })
}

/** Функция, отправляющая только изменённые поля собственного ресурса */
export function updateManagerResource(
  id: number,
  changes: Partial<ResourceInput>,
  signal?: AbortSignal,
): Promise<ManagerResource> {
  return requestResource(id, {
    method: 'PATCH',
    body: JSON.stringify(changes),
    signal,
  })
}

export interface CategoryOption {
  id: number
  name: string
}

export async function managerCategories(signal?: AbortSignal) {
  const options = await apiAllPages<CategoryOption>('/manager/categories/', signal)
  if (options.some((item) => typeof item.name !== 'string' || !item.name.trim()))
    throw new ApiError(200, 'INVALID_RESPONSE')
  return options
}
