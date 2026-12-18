import { useState } from 'react'
import type { QueryResult } from '../../features/client/useQuery'
import type { ClientBooking } from '../../services/clientBookings'
import { displayTime } from '../../features/manager/calendar/calendarTime'
import StatusPill from '../ui/StatusPill'
import Button from '../ui/Button'
import './BookingsCard.css'

interface BookingsCardProps {
  query: QueryResult<ClientBooking[]>
  onCancel?: (booking: ClientBooking) => void
}

export default function BookingsCard({ query, onCancel }: BookingsCardProps) {
  const [confirmedOnly, setConfirmedOnly] = useState(false)
  const { result, retry } = query
  if (!result) return <p role="status">Загружаем бронирования…</p>
  if ('error' in result)
    return (
      <div role="alert">
        Не удалось загрузить бронирования. <Button onClick={retry}>Повторить</Button>
      </div>
    )

  const items = result.data
  const visible = confirmedOnly ? items.filter((item) => item.status === 'CONFIRMED') : items
  return (
    <article className={onCancel ? 'bcard bcard--wide' : 'bcard'}>
      <div className="bcard__head">
        {!onCancel && (
          <h3 className="bcard__title">
            <a className="account-link" href="#my-bookings">
              Мои бронирования
            </a>
          </h3>
        )}
        <p className="bcard__sub">Московское время</p>
        <div className="bcard__tabs" role="group" aria-label="Фильтр бронирований">
          <button
            type="button"
            className="tab"
            aria-pressed={!confirmedOnly}
            onClick={() => setConfirmedOnly(false)}
          >
            Все брони
          </button>
          <button
            type="button"
            className="tab"
            aria-pressed={confirmedOnly}
            onClick={() => setConfirmedOnly(true)}
          >
            Подтверждённые
          </button>
        </div>
      </div>
      <ul className="bcard__rows" aria-live="polite">
        {!visible.length && (
          <li className="brow">
            {items.length ? 'Нет подходящих бронирований' : 'У вас пока нет бронирований'}
          </li>
        )}
        {(onCancel ? visible : visible.slice(0, 3)).map((item) => (
          <li className="brow" key={item.id}>
            <div>
              <p className="brow__title">
                №{item.id} · {item.resource_name}
              </p>
              <p className="brow__meta">
                {displayTime(item.start_at)} — {displayTime(item.end_at)} · Гостей — {item.guests}
              </p>
            </div>
            <StatusPill status={item.status} />
            {onCancel && item.status === 'CONFIRMED' && (
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Отменить бронь №${item.id}`}
                onClick={() => onCancel(item)}
              >
                Отменить
              </Button>
            )}
          </li>
        ))}
      </ul>
    </article>
  )
}
