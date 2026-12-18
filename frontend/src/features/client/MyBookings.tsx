import { useState } from 'react'
import Button from '../../components/ui/Button'
import BookingsCard from '../../components/bookings/BookingsCard'
import { cancelBooking, myBookings, type ClientBooking } from '../../services/clientBookings'
import { ApiError } from '../../services/api'
import ManagerDialog from '../manager/ManagerDialog'
import { displayTime } from '../manager/calendar/calendarTime'
import { useQuery } from './useQuery'

export default function MyBookings() {
  const { result, retry } = useQuery(myBookings)
  const [selected, setSelected] = useState<ClientBooking>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function cancel() {
    if (!selected || busy) return
    setBusy(true)
    setError('')
    try {
      await cancelBooking(selected.id)
      setNotice(`Бронь №${selected.id} отменена.`)
    } catch (failure) {
      if (!(failure instanceof ApiError) || ![404, 409].includes(failure.status)) {
        setError('Не удалось отменить бронь. Повторите попытку.')
        return
      }
      setNotice('Состояние брони изменилось. Список обновлён.')
    } finally {
      setBusy(false)
    }
    setSelected(undefined)
    retry()
  }

  return (
    <section className="container account-page">
      <div className="account-heading">
        <h1>Мои бронирования</h1>
        <Button href="#catalog">Найти ресурс</Button>
      </div>
      {notice && <p role="status">{notice}</p>}
      {!result ? (
        <p role="status">Загружаем бронирования…</p>
      ) : 'error' in result ? (
        <div role="alert">
          Не удалось загрузить бронирования. <Button onClick={retry}>Повторить</Button>
        </div>
      ) : (
        <BookingsCard
          variant="wide"
          items={result.data}
          onCancel={(item) => {
            setError('')
            setSelected(item)
          }}
        />
      )}
      {selected && (
        <ManagerDialog
          title={`Отменить бронь №${selected.id}?`}
          busy={busy}
          close={() => setSelected(undefined)}
        >
          <p>{selected.resource_name}</p>
          <p>
            {displayTime(selected.start_at)} — {displayTime(selected.end_at)}
          </p>
          {error && (
            <p role="alert" className="account-error">
              {error}
            </p>
          )}
          <div className="manager-actions">
            <Button disabled={busy} variant="ghost" onClick={() => setSelected(undefined)}>
              Вернуться
            </Button>
            <Button variant="danger" disabled={busy} onClick={cancel}>
              {busy ? 'Отменяем…' : 'Подтвердить отмену'}
            </Button>
          </div>
        </ManagerDialog>
      )}
    </section>
  )
}
