import { useState, type FormEvent } from 'react'
import { DateTime } from 'luxon'
import PriceTag from '../../components/catalog/PriceTag'
import Button from '../../components/ui/Button'
import { ApiError } from '../../services/api'
import { createBooking, type ClientBooking, type Listing } from '../../services/clientBookings'
import { displayTime, inputTime, zone } from '../manager/calendar/calendarTime'
import ManagerDialog from '../manager/ManagerDialog'
import { RESOURCE_KIND_LABELS } from '../manager/resourceTypes'
import { addressLabel } from './listingLabels'
import ResourceDetails from './ResourceDetails'
import './BookingForm.css'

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
      className={created ? 'booking-dialog' : 'booking-dialog booking-dialog--details'}
      header={
        created ? undefined : <p className="eyebrow">{RESOURCE_KIND_LABELS[item.category]}</p>
      }
      focusTitle
      closeButton={!created}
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
        <>
          <p className="booking-dialog__address">{addressLabel(item.address)}</p>
          <div className="booking-dialog__layout">
            <ResourceDetails item={item} />
            <section className="booking-dialog__panel">
              <h3>Выберите время</h3>
              <PriceTag price={item.price} />
              <form className="account-form" onSubmit={submit} noValidate>
                <fieldset disabled={busy}>
                  <div className="booking-dialog__period">
                    <label>
                      Начало
                      <input
                        required
                        type="datetime-local"
                        name="start"
                        aria-describedby="booking-zone"
                        defaultValue={inputTime(initial)}
                      />
                    </label>
                    <label>
                      Окончание
                      <input
                        required
                        type="datetime-local"
                        name="end"
                        aria-describedby="booking-zone"
                        defaultValue={inputTime(initial.plus({ hours: 1 }))}
                      />
                    </label>
                    <p className="booking-dialog__zone" id="booking-zone">
                      Московское время
                    </p>
                  </div>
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
            </section>
          </div>
        </>
      )}
    </ManagerDialog>
  )
}
