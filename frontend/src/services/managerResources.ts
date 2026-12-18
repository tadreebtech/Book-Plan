import type { ManagerResource, ResourceInput } from '../features/manager/resourceTypes'
import { ApiError, apiAllPages, apiRequest } from './api'

/** Функция, получающая только ресурсы текущего менеджера без параметра чужого владельца */
export async function managerResources(signal?: AbortSignal): Promise<ManagerResource[]> {
  return apiAllPages<ManagerResource>('/manager/resources/', signal)
}

/** Функция, скрывающая собственный ресурс с сохранением истории бронирований */
export async function hideManagerResource(id: number): Promise<void> {
  return apiRequest<void>(`/manager/resources/${id}/`, { method: 'DELETE' })
}

/** Функция, получающая карточку собственного ресурса по защищённому адресу */
export async function managerResource(id: number, signal?: AbortSignal): Promise<ManagerResource> {
  return apiRequest<ManagerResource>(`/manager/resources/${id}/`, { signal })
}

/** Функция, создающая ресурс текущего поставщика с редактируемыми полями */
export async function createManagerResource(
  input: ResourceInput,
  signal?: AbortSignal,
): Promise<ManagerResource> {
  return apiRequest<ManagerResource>('/manager/resources/', {
    method: 'POST',
    body: JSON.stringify(input),
    signal,
  })
}

/** Функция, отправляющая только изменённые поля собственного ресурса */
export async function updateManagerResource(
  id: number,
  changes: Partial<ResourceInput>,
  signal?: AbortSignal,
): Promise<ManagerResource> {
  return apiRequest<ManagerResource>(`/manager/resources/${id}/`, {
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
