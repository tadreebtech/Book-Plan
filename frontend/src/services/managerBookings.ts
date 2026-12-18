import { statuses } from '../features/manager/bookings/statuses'
import { ApiError, apiRequest, readPage, type ApiPage } from './api'

export interface IncomingBooking {
  id: number
  client: { name: string; email: string }
  resource: { name: string }
  period: { start_at: string; end_at: string }
  status: keyof typeof statuses
  created_at: string
}

export interface BookingDetails extends IncomingBooking {
  guests: number
}

export interface BookingFilters {
  date_from: string
  date_to: string
  resource_id: string
  status: string
}

const path = '/provider/bookings/'

function validBooking(item: IncomingBooking) {
  return (
    Number.isSafeInteger(item?.id) &&
    item.id > 0 &&
    typeof item.client?.name === 'string' &&
    typeof item.client.email === 'string' &&
    typeof item.resource?.name === 'string' &&
    typeof item.status === 'string' &&
    Object.hasOwn(statuses, item.status) &&
    Date.parse(item.period?.start_at) < Date.parse(item.period?.end_at)
  )
}

export async function incomingBookings(filters: BookingFilters, page: number, signal: AbortSignal) {
  const params = new URLSearchParams({ page: String(page), page_size: '12' })
  for (const [field, value] of Object.entries(filters)) {
    if (value) params.set(field, value)
  }
  const data = await apiRequest<ApiPage<IncomingBooking>>(`${path}?${params}`, { signal })
  return readPage(data, page, validBooking)
}

export async function incomingBooking(id: number, signal: AbortSignal) {
  const item = await apiRequest<BookingDetails>(`${path}${id}/`, { signal })
  if (item?.id !== id || !validBooking(item) || !Number.isInteger(item.guests)) {
    throw new ApiError(200, 'INVALID_RESPONSE')
  }
  return item
}

export async function cancelIncomingBooking(id: number) {
  const item = await apiRequest<BookingDetails>(`${path}${id}/cancel/`, { method: 'POST' })
  if (item?.id !== id || item.status !== 'CANCELLED') throw new ApiError(200, 'INVALID_RESPONSE')
}
