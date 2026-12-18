import { ApiError, apiRequest } from './api'

export interface Period {
  start: string
  end: string
}

export type CalendarEvent = Period & {
  id: number
  title: string
  resource_id: number
  resource_name: string
} & (
    | { type: 'booking'; status: 'confirmed' | 'cancelled' | 'completed' }
    | { type: 'block'; status: 'active'; reason: string }
  )

export async function calendarEvents(
  period: Period,
  resourceId?: number,
  signal?: AbortSignal,
): Promise<CalendarEvent[]> {
  const params = new URLSearchParams({ start: period.start, end: period.end })
  if (resourceId !== undefined) params.set('resource_id', String(resourceId))
  const events = await apiRequest<CalendarEvent[]>(`/manager/calendar/?${params}`, { signal })
  if (
    !Array.isArray(events) ||
    !events.every(
      (event) =>
        Number.isSafeInteger(event?.id) &&
        event.id > 0 &&
        Number.isSafeInteger(event.resource_id) &&
        event.resource_id > 0 &&
        typeof event.resource_name === 'string' &&
        typeof event.title === 'string' &&
        Date.parse(event.start) < Date.parse(event.end) &&
        ((event.type === 'booking' &&
          ['confirmed', 'completed', 'cancelled'].includes(event.status)) ||
          (event.type === 'block' &&
            event.status === 'active' &&
            typeof event.reason === 'string')),
    )
  )
    throw new ApiError(200, 'INVALID_RESPONSE')
  return events
}

export async function hasCalendarConflict(period: Period, resourceId: number) {
  const events = await calendarEvents(period, resourceId)
  return events.some((item) => item.status !== 'cancelled')
}
