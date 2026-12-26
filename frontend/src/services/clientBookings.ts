import { ApiError, apiRequest, readPage, type ApiPage } from './api'
import { isPrice, RESOURCE_KIND_LABELS, type ResourceKind } from '../features/manager/resourceTypes'
import { statuses } from '../features/manager/bookings/statuses'

export interface Listing {
  id: number
  title: string
  address: string
  description: string
  equipment: string[]
  category: ResourceKind
  capacity: number
  price: string | null
}

interface BookingInput {
  resource: number
  start_at: string
  end_at: string
  guests: number
}

export interface ClientBooking extends BookingInput {
  id: number
  resource_name: string
  resource_kind: ResourceKind
  status: keyof typeof statuses
  created_at: string
  updated_at: string
}

function isResourceKind(value: string | null): value is ResourceKind {
  return value !== null && Object.hasOwn(RESOURCE_KIND_LABELS, value)
}

function positive(value: number) {
  return Number.isSafeInteger(value) && value > 0
}

export async function searchListings(filters: URLSearchParams, signal: AbortSignal) {
  const params = new URLSearchParams()
  const category = filters.get('category')
  if (isResourceKind(category)) params.set('category', category)
  const search = filters.get('search')?.trim()
  if (search) params.set('search', search)
  const requested = Number(filters.get('page'))
  const page = positive(requested) ? requested : 1
  params.set('page', String(page))
  params.set('page_size', '12')
  const result = await apiRequest<ApiPage<Listing>>('/listings/?' + params, { signal })
  return readPage(
    result,
    page,
    (item) =>
      positive(item?.id) &&
      typeof item.title === 'string' &&
      typeof item.address === 'string' &&
      typeof item.description === 'string' &&
      Array.isArray(item.equipment) &&
      item.equipment.every((name) => typeof name === 'string') &&
      isResourceKind(item.category) &&
      positive(item.capacity) &&
      isPrice(item.price),
  )
}

function validBooking(item: ClientBooking) {
  return (
    positive(item?.id) &&
    positive(item.resource) &&
    positive(item.guests) &&
    typeof item.resource_name === 'string' &&
    isResourceKind(item.resource_kind) &&
    Object.hasOwn(statuses, item.status) &&
    Date.parse(item.start_at) < Date.parse(item.end_at)
  )
}

export async function myBookings(signal: AbortSignal) {
  const data = await apiRequest<ClientBooking[]>('/bookings/', { signal })
  if (!Array.isArray(data) || !data.every(validBooking)) throw new ApiError(200, 'INVALID_RESPONSE')
  return data
}

export async function createBooking(input: BookingInput) {
  const data = await apiRequest<ClientBooking>('/bookings/', {
    method: 'POST',
    body: JSON.stringify(input),
  })
  if (!validBooking(data) || data.resource !== input.resource || data.status !== 'CONFIRMED')
    throw new ApiError(201, 'INVALID_RESPONSE')
  return data
}

export async function cancelBooking(id: number) {
  const data = await apiRequest<ClientBooking>(`/bookings/${id}/cancel/`, { method: 'POST' })
  if (!validBooking(data) || data.id !== id || data.status !== 'CANCELLED')
    throw new ApiError(200, 'INVALID_RESPONSE')
  return data
}
