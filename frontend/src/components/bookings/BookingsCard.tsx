import { useState } from 'react'
import { BOOKINGS } from '../../data/bookings'
import type { Booking } from '../../types'
import StatusPill from '../ui/StatusPill'
import './BookingsCard.css'

export type BookingsCardVariant = 'default' | 'wide'

export interface BookingsCardProps {
  variant?: BookingsCardVariant
  items?: Booking[]
}

export default function BookingsCard({ variant = 'default', items = BOOKINGS }: BookingsCardProps) {
  const isWide = variant === 'wide'
  const [confirmedOnly, setConfirmedOnly] = useState(false)
  const visible = confirmedOnly ? items.filter((item) => item.status === 'Подтверждено') : items

  return (
    <article className={isWide ? 'bcard bcard--wide' : 'bcard'}>
      <div className="bcard__head">
        {/* Mobile design uses a short label instead of the full card title. */}
        <h3 className="bcard__title mobile-card-title">
          <span className="desktop-only">Мои бронирования</span>
          <span className="mobile-only">Пример интерфейса</span>
        </h3>
        <p className="bcard__sub">Пример интерфейса · демонстрационные данные</p>

        <div className="bcard__tabs" role="group" aria-label="Фильтр примера бронирований">
          <button
            type="button"
            className="tab"
            aria-pressed={!confirmedOnly}
            onClick={() => setConfirmedOnly(false)}
          >
            Все запросы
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
        {!visible.length && <li className="brow">Нет подходящих бронирований</li>}
        {visible.map((booking) => (
          <li className="brow" key={booking.id}>
            <div>
              <p className="brow__title">{booking.title}</p>
              <p className="brow__meta">{booking.meta}</p>
            </div>
            <StatusPill tone={booking.tone}>{booking.status}</StatusPill>
          </li>
        ))}
      </ul>
    </article>
  )
}
