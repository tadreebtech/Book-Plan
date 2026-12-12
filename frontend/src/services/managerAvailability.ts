import type { ScheduleRule } from '../features/manager/schedule'
import { apiRequest } from './api'

interface ScheduleResponse {
  rules: ScheduleRule[]
}

/** Функция, получающая еженедельное расписание собственного ресурса (TG-163) */
export async function resourceSchedule(id: number, signal?: AbortSignal): Promise<ScheduleRule[]> {
  const data = await apiRequest<ScheduleResponse>(`/manager/resources/${id}/schedule/`, { signal })
  return Array.isArray(data.rules) ? data.rules : []
}

/** Функция, полностью заменяющая расписание ресурса; пустой список удаляет все правила */
export async function saveResourceSchedule(
  id: number,
  rules: ScheduleRule[],
  signal?: AbortSignal,
): Promise<ScheduleRule[]> {
  const data = await apiRequest<ScheduleResponse>(`/manager/resources/${id}/schedule/`, {
    method: 'PUT',
    body: JSON.stringify({ rules }),
    signal,
  })
  return Array.isArray(data.rules) ? data.rules : []
}
