import type { ScheduleRule } from '../features/manager/schedule'
import { ApiError, apiAllPages, apiRequest } from './api'

interface ScheduleResponse {
  rules: ScheduleRule[]
}

/** Функция, отличающая пустое расписание от некорректного ответа API */
function readRules(data: ScheduleResponse): ScheduleRule[] {
  const time = /^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?$/
  if (
    !Array.isArray(data.rules) ||
    !data.rules.every(
      (rule) =>
        Number.isInteger(rule?.weekday) &&
        rule.weekday >= 0 &&
        rule.weekday < 7 &&
        time.test(rule.start_time) &&
        time.test(rule.end_time),
    )
  )
    throw new ApiError(200, 'INVALID_RESPONSE')
  return data.rules
}

/** Функция, получающая еженедельное расписание собственного ресурса (TG-163) */
export async function resourceSchedule(id: number, signal?: AbortSignal): Promise<ScheduleRule[]> {
  const data = await apiRequest<ScheduleResponse>(`/manager/resources/${id}/schedule/`, { signal })
  return readRules(data)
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
  return readRules(data)
}

export interface BlockInput {
  start_at: string
  end_at: string
  reason: string
}

export interface ResourceBlock extends BlockInput {
  id: number
}

export async function resourceBlocks(
  resourceId: number,
  signal?: AbortSignal,
): Promise<ResourceBlock[]> {
  const blocks = await apiAllPages<ResourceBlock>(
    `/manager/resources/${resourceId}/blocks/`,
    signal,
  )
  if (
    !blocks.every(
      (block) =>
        Number.isSafeInteger(block.id) &&
        block.id > 0 &&
        typeof block.reason === 'string' &&
        typeof block.start_at === 'string' &&
        typeof block.end_at === 'string' &&
        Date.parse(block.start_at) < Date.parse(block.end_at),
    )
  )
    throw new ApiError(200, 'INVALID_RESPONSE')
  return blocks
}

export function createResourceBlock(resourceId: number, input: BlockInput) {
  return apiRequest<ResourceBlock>(`/manager/resources/${resourceId}/blocks/`, {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function deleteResourceBlock(resourceId: number, blockId: number) {
  return apiRequest<void>(`/manager/resources/${resourceId}/blocks/${blockId}/`, {
    method: 'DELETE',
  })
}
