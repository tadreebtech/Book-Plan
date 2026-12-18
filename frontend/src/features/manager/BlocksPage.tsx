import { useEffect, useState } from 'react'
import type { FormEvent, ReactElement } from 'react'
import { DateTime } from 'luxon'
import { ApiError, isAccessError } from '../../services/api'
import { createResourceBlock, deleteResourceBlock } from '../../services/managerAvailability'
import { calendarEvents } from '../../services/managerCalendar'
import type { CalendarEvent } from '../../services/managerCalendar'
import { managerResource } from '../../services/managerResources'
import { displayTime, inputTime, zone } from './calendar/calendarTime'
import { ManagerLoading } from './ManagerAccess'
import { managerErrorMessage } from './managerError'
import type { ManagerResource } from './resourceTypes'
import './blocks.css'

type Block = Extract<CalendarEvent, { type: 'block' }>

/** На сколько лет вперёд страница показывает блокировки */
export const BLOCKS_HORIZON_YEARS = 5

/** Функция, загружающая действующие и будущие блокировки ресурса через API календаря */
async function loadBlocks(resourceId: number, signal?: AbortSignal): Promise<Block[]> {
  const now = DateTime.now()
  const events = await calendarEvents(
    {
      start: now.toUTC().toISO()!,
      end: now.plus({ years: BLOCKS_HORIZON_YEARS }).toUTC().toISO()!,
    },
    resourceId,
    signal,
  )
  return events.filter((event): event is Block => event.type === 'block')
}

/** Функция, предлагающая для новой блокировки ближайший час */
function defaultStart(): DateTime {
  return DateTime.now().setZone(zone).startOf('hour').plus({ hours: 1 })
}

export default function BlocksPage({ resourceId }: { resourceId: number }): ReactElement {
  const [resource, setResource] = useState<ManagerResource | null>(null)
  const [blocks, setBlocks] = useState<Block[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [loadError, setLoadError] = useState('')
  const [start, setStart] = useState(() => inputTime(defaultStart()))
  const [end, setEnd] = useState(() => inputTime(defaultStart().plus({ hours: 1 })))
  const [reason, setReason] = useState('')
  const [formError, setFormError] = useState('')
  const [warning, setWarning] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [confirmId, setConfirmId] = useState<number | null>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const [notice, setNotice] = useState('')
  const [listError, setListError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    let isCurrent = true
    Promise.all([
      managerResource(resourceId, controller.signal),
      loadBlocks(resourceId, controller.signal),
    ]).then(
      ([item, items]) => {
        if (!isCurrent) return
        setResource(item)
        setBlocks(items)
        setState('ready')
      },
      (failure: unknown) => {
        if (!isCurrent) return
        setLoadError(managerErrorMessage(failure))
        setState('error')
      },
    )
    return () => {
      isCurrent = false
      controller.abort()
    }
  }, [resourceId, attempt])

  /** Функция, переводящая страницу в состояние ошибки, если пропал доступ */
  function handleAccess(failure: unknown): void {
    if (!isAccessError(failure)) return
    setLoadError(managerErrorMessage(failure))
    setState('error')
  }

  /** Функция, повторно запрашивающая список после создания или удаления */
  async function refresh(): Promise<void> {
    try {
      setBlocks(await loadBlocks(resourceId))
    } catch (failure) {
      setListError('Список не обновился. Обновите страницу, чтобы увидеть изменения.')
      handleAccess(failure)
    }
  }

  /** Функция, сбрасывающая предупреждения после изменения полей формы */
  function edited(): void {
    setWarning('')
    setFormError('')
    setNotice('')
  }

  /** Функция, проверяющая и создающая блокировку */
  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (isSaving) return
    setNotice('')
    setListError('')
    const from = DateTime.fromISO(start, { zone })
    const to = DateTime.fromISO(end, { zone })
    if (!from.isValid || !to.isValid) {
      setFormError('Укажите дату и время начала и окончания.')
      return
    }
    if (to <= from) {
      setFormError('Окончание должно быть позже начала.')
      return
    }
    if (from.toMillis() < Date.now()) {
      setFormError('Блокировка не может начинаться в прошлом.')
      return
    }
    const period = { start: from.toUTC().toISO()!, end: to.toUTC().toISO()! }
    setIsSaving(true)
    setFormError('')
    try {
      // Как в календаре: пересечение разрешено, но менеджер подтверждает его явно.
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
        reason: reason.trim(),
      })
      setWarning('')
      setReason('')
      setNotice('Блокировка добавлена.')
      await refresh()
    } catch (failure) {
      setWarning('')
      setFormError(managerErrorMessage(failure))
      handleAccess(failure)
    } finally {
      setIsSaving(false)
    }
  }

  /** Функция, удаляющая блокировку после подтверждения */
  async function remove(block: Block): Promise<void> {
    if (deletingId !== null) return
    setDeletingId(block.id)
    setNotice('')
    setListError('')
    try {
      await deleteResourceBlock(resourceId, block.id)
      setNotice('Блокировка удалена.')
    } catch (failure) {
      setListError(
        failure instanceof ApiError && failure.status === 404
          ? 'Блокировка уже удалена или недоступна.'
          : managerErrorMessage(failure),
      )
      handleAccess(failure)
    } finally {
      setConfirmId(null)
      setDeletingId(null)
    }
    await refresh()
  }

  if (state === 'loading') return <ManagerLoading text="Загружаем блокировки…" />

  if (state === 'error' || !resource) {
    return (
      <section className="manager-state" role="alert">
        <h1>Не удалось открыть блокировки</h1>
        <p>{loadError}</p>
        <div className="manager-actions">
          <button
            className="manager-button"
            type="button"
            onClick={() => {
              setState('loading')
              setAttempt((value) => value + 1)
            }}
          >
            Повторить
          </button>
          <a className="manager-button manager-button--secondary" href="/manager/resources">
            Мои ресурсы
          </a>
        </div>
      </section>
    )
  }

  return (
    <>
      <div className="manager-heading">
        <div>
          <a className="blocks-back" href="/manager/resources">
            ← Мои ресурсы
          </a>
          <h1>Блокировки</h1>
          <p>«{resource.name}». В закрытый период ресурс нельзя забронировать. Время московское.</p>
        </div>
      </div>

      {notice && (
        <div className="manager-notice" role="status">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} aria-label="Закрыть уведомление">
            Закрыть
          </button>
        </div>
      )}

      <div className="blocks">
        <form className="blocks-form" onSubmit={submit} noValidate>
          <h2>Новая блокировка</h2>
          <fieldset disabled={isSaving}>
            <label className="manager-field">
              Начало
              <input
                type="datetime-local"
                required
                value={start}
                onChange={(event) => {
                  setStart(event.target.value)
                  edited()
                }}
              />
            </label>
            <label className="manager-field">
              Окончание
              <input
                type="datetime-local"
                required
                value={end}
                onChange={(event) => {
                  setEnd(event.target.value)
                  edited()
                }}
              />
            </label>
            <label className="manager-field">
              Причина (необязательно)
              <input
                value={reason}
                placeholder="Например, ремонт"
                onChange={(event) => {
                  setReason(event.target.value)
                  edited()
                }}
              />
            </label>
          </fieldset>
          {warning && (
            <p className="blocks-warning" role="alert">
              {warning}
            </p>
          )}
          {formError && (
            <p className="manager-notice manager-notice--error" role="alert">
              {formError}
            </p>
          )}
          <div className="manager-actions">
            <button className="manager-button" type="submit" disabled={isSaving}>
              {isSaving ? 'Сохраняем…' : warning ? 'Всё равно добавить' : 'Добавить блокировку'}
            </button>
          </div>
        </form>

        <section className="blocks-list" aria-labelledby="blocks-list-title">
          <h2 id="blocks-list-title">Текущие и будущие</h2>
          {listError && (
            <p className="manager-notice manager-notice--error" role="alert">
              {listError}
            </p>
          )}
          {blocks.length === 0 ? (
            <p className="manager-muted">Закрытых периодов нет. Ресурс доступен по часам работы.</p>
          ) : (
            <ul>
              {blocks.map((block) => {
                const label = `${displayTime(block.start)} – ${displayTime(block.end)}`
                const busy = deletingId === block.id
                return (
                  <li key={block.id} className="blocks-item">
                    <div>
                      <p className="blocks-item__period">{label}</p>
                      <p className="manager-muted">{block.reason || 'Причина не указана'}</p>
                    </div>
                    {confirmId === block.id ? (
                      <div className="blocks-item__confirm" role="group" aria-label="Подтверждение">
                        <span>Удалить?</span>
                        <button
                          type="button"
                          className="manager-button"
                          disabled={busy}
                          onClick={() => void remove(block)}
                        >
                          {busy ? 'Удаляем…' : 'Да, удалить'}
                        </button>
                        <button
                          type="button"
                          className="manager-button manager-button--secondary"
                          disabled={busy}
                          onClick={() => setConfirmId(null)}
                        >
                          Отмена
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="blocks-delete"
                        disabled={deletingId !== null}
                        onClick={() => setConfirmId(block.id)}
                        aria-label={`Удалить блокировку ${label}`}
                      >
                        Удалить
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
          <p className="manager-muted blocks-hint">
            Блокировки также видны в <a href="/manager/calendar">календаре</a>.
          </p>
        </section>
      </div>
    </>
  )
}
