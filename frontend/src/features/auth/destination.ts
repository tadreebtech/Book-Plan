import type { SessionUser } from '../../services/session'

export function destination(next: string, user: SessionUser) {
  if (/^#(catalog|my-bookings)(\?|$)/.test(next)) return next
  if (user.role !== 'MANAGER') return '#catalog'
  return /^\/manager\/(calendar|bookings|resources(\/new|\/[1-9]\d*\/(edit|schedule|blocks))?)$/.test(
    next,
  )
    ? next
    : '/manager/resources'
}
