import { useState, type FormEvent } from 'react'
import { DateTime } from 'luxon'
import Button from '../../components/ui/Button'
import { ApiError } from '../../services/api'
import { createBooking, type ClientBooking, type Listing } from '../../services/clientBookings'
import { displayTime, inputTime, zone } from '../manager/calendar/calendarTime'
import ManagerDialog from '../manager/ManagerDialog'

export default function BookingForm({ item, close }: { item: Listing; close: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState<ClientBooking>()
  const [initial] = useState(() => DateTime.now().setZone(zone).startOf('hour').plus({ hours: 1 }))

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || created) return
    const form = new FormData(event.currentTarget)
    const start = DateTime.fromISO(String(form.get('start')), { zone })
    const end = DateTime.fromISO(String(form.get('end')), { zone })
    const guests = Number(form.get('guests'))
    if (!start.isValid || !end.isValid || start.toMillis() <= Date.now() || end <= start)
      return setError('Выберите начало в будущем и окончание позже начала.')
    if (!Number.isInteger(guests) || guests < 1 || guests > item.capacity)
      return setError(`Число гостей должно быть от 1 до ${item.capacity}.`)
    setBusy(true)
    setError('')
    try {
      setCreated(
        await createBooking({
          resource: item.id,
          start_at: start.toUTC().toISO(),
          end_at: end.toUTC().toISO(),
          guests,
        }),
      )
    } catch (failure) {
      const code = failure instanceof ApiError ? failure.code : ''
      switch (code) {
        case 'RESOURCE_UNAVAILABLE':
          setError('Ресурс недоступен в это время. Выберите другой период или ресурс.')
          break
        case 'BOOKING_CONFLICT':
          setError('Это время уже занято. Выберите другой период.')
          break
        case 'CAPACITY_EXCEEDED':
          setError('Гостей больше, чем мест. Уменьшите число гостей.')
          break
        case 'INVALID_BOOKING':
        case 'VALIDATION_ERROR':
          setError('Проверьте время бронирования и число гостей.')
          break
        default:
          setError('Не удалось подтвердить бронь. Перед повтором проверьте «Мои брони».')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <ManagerDialog
      busy={busy}
      close={close}
      title={created ? 'Бронирование подтверждено' : item.title}
    >
      {created ? (
        <>
          <p role="status">
            Бронь №{created.id} · {created.resource_name}
          </p>
          <p>
            {displayTime(created.start_at)} — {displayTime(created.end_at)}
          </p>
          <p>Гостей — {created.guests}</p>
          <div className="manager-actions">
            <Button variant="ghost" onClick={close}>
              Закрыть
            </Button>
            <Button href="#my-bookings">Мои брони</Button>
          </div>
        </>
      ) : (
        <form className="account-form" onSubmit={submit} noValidate>
          <fieldset disabled={busy}>
            <label>
              Начало
              <input
                required
                type="datetime-local"
                name="start"
                defaultValue={inputTime(initial)}
              />
            </label>
            <label>
              Окончание
              <input
                required
                type="datetime-local"
                name="end"
                defaultValue={inputTime(initial.plus({ hours: 1 }))}
              />
            </label>
            <label>
              Гостей (до {item.capacity})
              <input
                type="number"
                name="guests"
                required
                min={1}
                max={item.capacity}
                defaultValue={1}
              />
            </label>
          </fieldset>
          {error && (
            <p className="account-error" role="alert">
              {error}
            </p>
          )}
          <div className="manager-actions">
            <Button variant="ghost" disabled={busy} onClick={close}>
              Отмена
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Бронируем…' : 'Забронировать'}
            </Button>
          </div>
        </form>
      )}
    </ManagerDialog>
  )
}
