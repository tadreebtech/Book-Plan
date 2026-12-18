import { useEffect, useState } from 'react'
import type { ApiPage } from '../../../services/api'
import { incomingBookings } from '../../../services/managerBookings'
import type { BookingFilters, IncomingBooking } from '../../../services/managerBookings'
import { managerResources } from '../../../services/managerResources'
import { ManagerLoading } from '../ManagerAccess'
import { managerErrorMessage } from '../managerError'
import type { ManagerResource } from '../resourceTypes'
import { displayTime } from '../calendar/calendarTime'
import BookingDialog from './BookingDialog'
import { statuses } from './statuses'
import './bookings.css'

const empty: BookingFilters = { date_from: '', date_to: '', status: '', resource_id: '' }

export default function BookingsPage() {
  const [resources, setResources] = useState<ManagerResource[]>([])
  const [resourceError, setResourceError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [filters, setFilters] = useState(empty)
  const [page, setPage] = useState(1)
  const [data, setData] = useState<ApiPage<IncomingBooking>>()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [selected, setSelected] = useState<number>()
  const invalid = Boolean(
    filters.date_from && filters.date_to && filters.date_from > filters.date_to,
  )

  useEffect(() => {
    const controller = new AbortController()
    managerResources(controller.signal).then(
      (items) => {
        if (!controller.signal.aborted) setResources(items)
      },
      (failure) => {
        if (!controller.signal.aborted) setResourceError(managerErrorMessage(failure))
      },
    )
    return () => controller.abort()
  }, [attempt])

  useEffect(() => {
    if (invalid) return
    const controller = new AbortController()
    incomingBookings(filters, page, controller.signal).then(
      (result) => {
        if (controller.signal.aborted) return
        // Отмена последней подходящей брони может убрать текущую страницу.
        const last = Math.max(1, Math.ceil(result.count / result.page_size))
        if (page > last) setPage(last)
        else setData(result)
      },
      (failure) => {
        if (!controller.signal.aborted) setError(managerErrorMessage(failure))
      },
    )
    return () => controller.abort()
  }, [filters, page, invalid])

  function load(next: BookingFilters, number = 1) {
    setFilters({ ...next })
    setPage(number)
    setData(undefined)
    setError('')
    setNotice('')
  }

  function change(field: keyof BookingFilters, value: string) {
    load({ ...filters, [field]: value })
  }

  const total = data ? Math.ceil(data.count / data.page_size) : 0
  return (
    <section className="incoming">
      <div className="manager-heading">
        <div>
          <p className="eyebrow">Кабинет поставщика</p>
          <h1>Бронирования</h1>
          <p>Заявки на ваши ресурсы · Московское время</p>
        </div>
      </div>
      <div className="incoming-filters" role="search" aria-label="Фильтры бронирований">
        <label className="manager-field">
          Ресурс
          <select
            value={filters.resource_id}
            onChange={(event) => change('resource_id', event.target.value)}
          >
            <option value="">Все ресурсы</option>
            {resources.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} · №{item.id}
              </option>
            ))}
          </select>
        </label>
        <label className="manager-field">
          Статус
          <select value={filters.status} onChange={(event) => change('status', event.target.value)}>
            <option value="">Все статусы</option>
            {Object.entries(statuses).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="manager-field">
          Дата с
          <input
            type="date"
            value={filters.date_from}
            aria-invalid={invalid}
            onChange={(event) => change('date_from', event.target.value)}
          />
        </label>
        <label className="manager-field">
          Дата по
          <input
            type="date"
            value={filters.date_to}
            aria-invalid={invalid}
            onChange={(event) => change('date_to', event.target.value)}
          />
        </label>
        <button
          className="manager-button manager-button--secondary"
          type="button"
          onClick={() => load(empty)}
        >
          Сбросить
        </button>
      </div>
      {resourceError && (
        <div role="alert" className="manager-notice manager-notice--error">
          <span>Не удалось загрузить фильтр ресурсов. {resourceError}</span>
          <button
            type="button"
            onClick={() => {
              setResourceError('')
              setAttempt((value) => value + 1)
            }}
          >
            Повторить
          </button>
        </div>
      )}
      {notice && (
        <p className="manager-notice" role="status">
          {notice}
        </p>
      )}
      {invalid ? (
        <p role="alert" className="manager-notice manager-notice--error">
          Дата окончания периода не может быть раньше начала.
        </p>
      ) : error ? (
        <div className="manager-notice manager-notice--error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => load(filters, page)}>
            Повторить
          </button>
        </div>
      ) : !data ? (
        <ManagerLoading text="Загружаем бронирования…" />
      ) : !data.count ? (
        <div className="manager-state" role="status">
          <h2>Бронирований нет</h2>
          <p>
            {Object.values(filters).some(Boolean)
              ? 'Измените фильтры или сбросьте их.'
              : 'Здесь появятся бронирования ваших ресурсов.'}
          </p>
        </div>
      ) : (
        <>
          <p className="manager-muted" role="status">
            Найдено бронирований: {data.count}
          </p>
          <ul className="incoming-list">
            {data.results.map((item) => (
              <li key={item.id}>
                <div>
                  <span className="eyebrow">Бронь №{item.id}</span>
                  <h2>{item.resource.name}</h2>
                </div>
                <div>
                  <strong>{item.client.name}</strong>
                  <p className="manager-muted">{item.client.email || 'Почта не указана'}</p>
                </div>
                <div>
                  <p>С {displayTime(item.period.start_at)}</p>
                  <p>До {displayTime(item.period.end_at)}</p>
                </div>
                <span className="incoming-status" data-status={item.status}>
                  {statuses[item.status]}
                </span>
                <button
                  className="manager-button manager-button--secondary"
                  type="button"
                  aria-label={`Подробнее о бронировании №${item.id}`}
                  onClick={() => setSelected(item.id)}
                >
                  Подробнее
                </button>
              </li>
            ))}
          </ul>
          {total > 1 && (
            <nav aria-label="Страницы бронирований" className="incoming-pages">
              <button
                type="button"
                className="manager-button manager-button--secondary"
                disabled={page === 1}
                onClick={() => load(filters, page - 1)}
              >
                Назад
              </button>
              <span>
                {page} из {total}
              </span>
              <button
                type="button"
                className="manager-button manager-button--secondary"
                disabled={page >= total}
                onClick={() => load(filters, page + 1)}
              >
                Далее
              </button>
            </nav>
          )}
        </>
      )}
      {selected && (
        <BookingDialog
          id={selected}
          close={() => setSelected(undefined)}
          onChanged={(message) => {
            setSelected(undefined)
            load(filters, page)
            setNotice(message)
          }}
        />
      )}
    </section>
  )
}
