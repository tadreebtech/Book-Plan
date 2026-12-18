import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { DateTime } from 'luxon'
import { ApiError } from '../../../services/api'
import { createResourceBlock, deleteResourceBlock } from '../../../services/managerAvailability'
import { calendarEvents, incomingBooking } from '../../../services/managerCalendar'
import type { BookingDetails, CalendarEvent } from '../../../services/managerCalendar'
import type { ManagerResource } from '../resourceTypes'
import { managerErrorMessage } from '../managerError'
import { displayTime, inputTime, zone } from './calendarTime'

export type Selection = CalendarEvent | { type: 'create'; start: DateTime; resourceId?: number }

interface DialogProps {
  selection: Selection
  resources: ManagerResource[]
  close: () => void
  saved: () => void
}

const statuses = {
  CONFIRMED: 'Подтверждено',
  CANCELLED: 'Отменено',
  COMPLETED: 'Завершено',
}

function BookingInfo({ id }: { id: number }) {
  const [booking, setBooking] = useState<BookingDetails>()
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    incomingBooking(id, controller.signal).then(
      (item) => {
        if (!controller.signal.aborted) setBooking(item)
      },
      (failure) => {
        if (!controller.signal.aborted)
          setError(
            failure instanceof ApiError && failure.status === 404
              ? 'Бронирование больше недоступно.'
              : managerErrorMessage(failure),
          )
      },
    )
    return () => controller.abort()
  }, [id, attempt])

  if (error)
    return (
      <div className="manager-notice manager-notice--error" role="alert">
        <span>{error}</span>
        <button
          type="button"
          onClick={() => {
            setError('')
            setAttempt((value) => value + 1)
          }}
        >
          Повторить
        </button>
      </div>
    )
  if (!booking) return <p role="status">Загружаем бронирование…</p>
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

export default function CalendarDialog({ selection, resources, close, saved }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [warning, setWarning] = useState('')
  const booking = selection.type === 'booking'
  const deleting = selection.type === 'block'

  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || booking) return
    const fields = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      if (deleting) {
        await deleteResourceBlock(selection.resource_id, selection.id)
      } else {
        const resourceId = Number(fields.get('resource'))
        const start = DateTime.fromISO(String(fields.get('start')), { zone })
        const end = DateTime.fromISO(String(fields.get('end')), { zone })
        if (!resources.some((item) => item.id === resourceId)) {
          setError('Выберите ресурс.')
          return
        }
        if (!start.isValid || !end.isValid || end <= start) {
          setError('Окончание должно быть позже начала.')
          return
        }
        if (start.toMillis() < Date.now()) {
          setError('Блокировка не может начинаться в прошлом.')
          return
        }
        const period = { start: start.toISO(), end: end.toISO() }
        // Введённые границы могут выходить за пределы загруженной сетки.
        if (!warning) {
          const events = await calendarEvents(period, resourceId)
          if (events.some((item) => item.status !== 'cancelled')) {
            setWarning(
              'В этом интервале уже есть бронирование или блокировка. Существующие записи сохранятся.',
            )
            return
          }
        }
        await createResourceBlock(resourceId, {
          start_at: period.start,
          end_at: period.end,
          reason: String(fields.get('reason') ?? '').trim(),
        })
      }
      saved()
    } catch (failure) {
      setWarning('')
      setError(
        failure instanceof ApiError && failure.status === 404 && deleting
          ? 'Блокировка уже удалена или недоступна.'
          : managerErrorMessage(failure),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="calendar-dialog-title"
      className="calendar-dialog"
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) close()
      }}
    >
      <p className="eyebrow">Московское время</p>
      <h2 id="calendar-dialog-title">
        {booking
          ? `Бронирование №${selection.id}`
          : deleting
            ? 'Удалить блокировку?'
            : 'Новая блокировка'}
      </h2>
      <form
        onSubmit={submit}
        onChange={() => {
          setWarning('')
          setError('')
        }}
      >
        {booking ? (
          <BookingInfo id={selection.id} />
        ) : deleting ? (
          <dl>
            <dt>Ресурс</dt>
            <dd>{selection.resource_name}</dd>
            <dt>Начало</dt>
            <dd>{displayTime(selection.start)}</dd>
            <dt>Окончание</dt>
            <dd>{displayTime(selection.end)}</dd>
            <dt>Причина</dt>
            <dd>{selection.reason || 'Не указана'}</dd>
          </dl>
        ) : (
          <fieldset disabled={busy}>
            <label className="manager-field">
              Ресурс
              <select name="resource" required defaultValue={selection.resourceId ?? ''}>
                <option value="">Выберите ресурс</option>
                {resources.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · №{item.id}
                  </option>
                ))}
              </select>
            </label>
            <label className="manager-field">
              Начало
              <input
                name="start"
                type="datetime-local"
                required
                defaultValue={inputTime(selection.start)}
              />
            </label>
            <label className="manager-field">
              Окончание
              <input
                name="end"
                type="datetime-local"
                required
                defaultValue={inputTime(selection.start.plus({ hours: 1 }))}
              />
            </label>
            <label className="manager-field">
              Причина (необязательно)
              <input name="reason" placeholder="Например, технические работы" />
            </label>
          </fieldset>
        )}
        {warning && (
          <p className="calendar-warning" role="alert">
            {warning}
          </p>
        )}
        {error && (
          <p className="manager-notice manager-notice--error" role="alert">
            {error}
          </p>
        )}
        <div className="manager-actions">
          <button
            type="button"
            className="manager-button manager-button--secondary"
            disabled={busy}
            onClick={close}
          >
            {booking ? 'Закрыть' : 'Отмена'}
          </button>
          {!booking && (
            <button className="manager-button" type="submit" disabled={busy}>
              {busy
                ? 'Выполняем…'
                : deleting
                  ? 'Удалить'
                  : warning
                    ? 'Всё равно создать'
                    : 'Создать блокировку'}
            </button>
          )}
        </div>
      </form>
    </dialog>
  )
}
