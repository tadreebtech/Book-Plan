import type { ManagerResource, ResourceInput } from '../features/manager/resourceTypes'
import { apiAllPages, apiRequest } from './api'

/** Функция, проверяющая роль поставщика через список ресурсов, доступный только менеджерам */
export async function checkManagerAccess(signal?: AbortSignal): Promise<void> {
  await apiRequest('/manager/resources/?page_size=1', { signal })
}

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
