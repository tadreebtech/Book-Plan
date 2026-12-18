import type { BookingDetails } from '../../../services/managerBookings'
import { displayTime } from '../calendar/calendarTime'
import { statuses } from './statuses'

export default function BookingFacts({ booking }: { booking: BookingDetails }) {
  return (
    <dl>
      <dt>Клиент</dt>
      <dd>{booking.client.name}</dd>
      <dt>Электронная почта</dt>
      <dd>{booking.client.email || 'Не указана'}</dd>
      <dt>Ресурс</dt>
      <dd>{booking.resource.name}</dd>
      <dt>Начало</dt>
      <dd>{displayTime(booking.period.start_at)}</dd>
      <dt>Окончание</dt>
      <dd>{displayTime(booking.period.end_at)}</dd>
      <dt>Статус</dt>
      <dd>{statuses[booking.status]}</dd>
      <dt>Гостей</dt>
      <dd>{booking.guests}</dd>
      <dt>Создано</dt>
      <dd>{displayTime(booking.created_at)}</dd>
    </dl>
  )
}
