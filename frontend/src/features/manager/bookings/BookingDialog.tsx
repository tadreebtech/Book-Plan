import { useEffect, useState } from 'react'
import { ApiError } from '../../../services/api'
import { cancelIncomingBooking, incomingBooking } from '../../../services/managerBookings'
import type { BookingDetails } from '../../../services/managerBookings'
import ManagerDialog from '../ManagerDialog'
import { managerErrorMessage } from '../managerError'
import BookingFacts from './BookingFacts'

interface Props {
  id: number
  close: () => void
  onChanged?: (message: string) => void
}

export default function BookingDialog({ id, close, onChanged }: Props) {
  const [openedAt] = useState(() => Date.now())
  const [booking, setBooking] = useState<BookingDetails>()
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)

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

  const canCancel =
    onChanged && booking?.status === 'CONFIRMED' && Date.parse(booking.period.end_at) > openedAt

  async function cancel() {
    if (!confirming || !onChanged || busy) return
    setBusy(true)
    setError('')
    try {
      await cancelIncomingBooking(id)
      onChanged(`Бронирование №${id} отменено.`)
    } catch (failure) {
      if (failure instanceof ApiError) {
        if (failure.code === 'ALREADY_CANCELLED')
          return onChanged(`Бронирование №${id} уже отменено.`)
        if (failure.code === 'BOOKING_COMPLETED')
          return onChanged('Время бронирования истекло. Отмена недоступна.')
        if ([401, 403, 404].includes(failure.status))
          return onChanged('Бронирование больше недоступно.')
      }
      setError(managerErrorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <ManagerDialog title={`Бронирование №${id}`} close={close} busy={busy}>
      {booking ? (
        <BookingFacts booking={booking} />
      ) : (
        !error && <p role="status">Загружаем бронирование…</p>
      )}
      {error && (
        <div className="manager-notice manager-notice--error" role="alert">
          <span>{error}</span>
          {!booking && (
            <button
              type="button"
              onClick={() => {
                setError('')
                setAttempt((value) => value + 1)
              }}
            >
              Повторить
            </button>
          )}
        </div>
      )}
      {confirming && (
        <p role="alert" className="manager-notice manager-notice--error">
          Отменить бронирование №{id}? Восстановить бронь будет нельзя.
        </p>
      )}
      <div className="manager-actions">
        <button
          type="button"
          className="manager-button manager-button--secondary"
          disabled={busy}
          onClick={() => {
            if (confirming) {
              setConfirming(false)
              setError('')
            } else close()
          }}
        >
          {confirming ? 'Назад' : 'Закрыть'}
        </button>
        {confirming ? (
          <button
            type="button"
            className="manager-button manager-button--danger"
            disabled={busy}
            onClick={cancel}
          >
            {busy ? 'Отменяем…' : 'Подтвердить отмену'}
          </button>
        ) : (
          canCancel && (
            <button
              type="button"
              className="manager-button manager-button--danger"
              onClick={() => setConfirming(true)}
            >
              Отменить бронь
            </button>
          )
        )}
      </div>
    </ManagerDialog>
  )
}
