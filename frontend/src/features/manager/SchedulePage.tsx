import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactElement } from 'react'
import { managerErrorMessage } from './managerError'
import { isAccessError } from '../../services/api'
import { resourceSchedule, saveResourceSchedule } from '../../services/managerAvailability'
import { managerResource } from '../../services/managerResources'
import { ManagerLoading } from './ManagerAccess'
import type { ManagerResource } from './resourceTypes'
import {
  copyDayToAll,
  DEFAULT_RANGE,
  emptyWeek,
  hasErrors,
  rulesFromWeek,
  sameWeek,
  validateWeek,
  WEEKDAYS,
  weekFromRules,
} from './schedule'
import type { TimeRange, WeekSchedule } from './schedule'
import './schedule.css'

export default function SchedulePage({ resourceId }: { resourceId: number }): ReactElement {
  const [resource, setResource] = useState<ManagerResource | null>(null)
  const [saved, setSaved] = useState<WeekSchedule>(emptyWeek)
  const [week, setWeek] = useState<WeekSchedule>(emptyWeek)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [loadError, setLoadError] = useState('')
  const [showErrors, setShowErrors] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [saveError, setSaveError] = useState('')
  const form = useRef<HTMLFormElement>(null)
  const alert = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!saveError || isSaving) return
    const invalid = form.current?.querySelector<HTMLInputElement>('input[aria-invalid="true"]')
    const target = invalid ?? alert.current
    target?.focus()
  }, [saveError, isSaving])

  useEffect(() => {
    const controller = new AbortController()
    let isCurrent = true
    Promise.all([
      managerResource(resourceId, controller.signal),
      resourceSchedule(resourceId, controller.signal),
    ]).then(
      ([item, rules]) => {
        if (!isCurrent) return
        const loaded = weekFromRules(rules)
        setResource(item)
        setSaved(loaded)
        setWeek(loaded)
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

  const isDirty = !sameWeek(week, saved)
  const errors = validateWeek(week)

  useEffect(() => {
    if (!isDirty) return
    /** Функция, предупреждающая о несохранённых изменениях при уходе со страницы */
    const warn = (event: BeforeUnloadEvent): void => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [isDirty])

  /** Функция, меняющая один день недели и сбрасывающая старые уведомления */
  function updateDay(
    weekday: number,
    change: (ranges: TimeRange[], open: boolean) => Partial<WeekSchedule[number]>,
  ): void {
    setNotice('')
    setSaveError('')
    setWeek((current) =>
      current.map((day, index) =>
        index === weekday ? { ...day, ...change(day.ranges, day.open) } : day,
      ),
    )
  }

  /** Функция, открывающая или закрывающая день; у нового рабочего дня есть интервал по умолчанию */
  function toggleDay(weekday: number, open: boolean): void {
    updateDay(weekday, (ranges) => ({
      open,
      ranges: open && !ranges.length ? [{ ...DEFAULT_RANGE }] : ranges,
    }))
  }

  /** Функция, меняющая время начала или окончания интервала */
  function setTime(weekday: number, index: number, field: keyof TimeRange, value: string): void {
    updateDay(weekday, (ranges) => ({
      ranges: ranges.map((range, i) => (i === index ? { ...range, [field]: value } : range)),
    }))
  }

  /** Функция, добавляющая интервал после последнего интервала дня */
  function addRange(weekday: number): void {
    updateDay(weekday, (ranges) => {
      const last = ranges[ranges.length - 1]
      const next =
        last && last.end && last.end < '23:00'
          ? { start: last.end, end: '23:00' }
          : { ...DEFAULT_RANGE }
      return { ranges: [...ranges, next] }
    })
  }

  /** Функция, удаляющая интервал; день без интервалов становится выходным */
  function removeRange(weekday: number, index: number): void {
    updateDay(weekday, (ranges) => {
      const rest = ranges.filter((_, i) => i !== index)
      return { ranges: rest, open: rest.length > 0 }
    })
  }

  /** Функция, копирующая расписание дня на всю неделю */
  function copyToAll(weekday: number): void {
    setWeek((current) => copyDayToAll(current, weekday))
    setSaveError('')
    setNotice(
      `Расписание дня «${WEEKDAYS[weekday]}» скопировано на все дни. Не забудьте сохранить.`,
    )
  }

  /** Функция, проверяющая форму и отправляющая расписание целиком */
  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (isSaving || !isDirty) return
    setShowErrors(true)
    setNotice('')
    setSaveError('')
    if (hasErrors(errors)) {
      setSaveError('Исправьте ошибки в расписании, отмеченные ниже.')
      return
    }
    setIsSaving(true)
    try {
      const rules = await saveResourceSchedule(resourceId, rulesFromWeek(week))
      const stored = weekFromRules(rules)
      setSaved(stored)
      setWeek(stored)
      setShowErrors(false)
      setNotice('Расписание сохранено.')
    } catch (failure) {
      setSaveError(managerErrorMessage(failure))
      if (isAccessError(failure)) {
        setLoadError(managerErrorMessage(failure))
        setState('error')
      }
    } finally {
      setIsSaving(false)
    }
  }

  if (state === 'loading') return <ManagerLoading text="Загружаем расписание…" />

  if (state === 'error' || !resource) {
    return (
      <section className="manager-state" role="alert">
        <h1>Не удалось открыть расписание</h1>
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

  const openDays = week.filter((day) => day.open).length

  return (
    <>
      <div className="manager-heading">
        <div>
          <a className="schedule-back" href="/manager/resources">
            ← Мои ресурсы
          </a>
          <h1>Часы работы</h1>
          <p>«{resource.name}». Задайте интервалы, чтобы ограничить время бронирования.</p>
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
      {saveError && (
        <div
          ref={alert}
          tabIndex={-1}
          className="manager-notice manager-notice--error"
          role="alert"
        >
          <span>{saveError}</span>
        </div>
      )}

      <form ref={form} className="schedule" onSubmit={submit} noValidate>
        <p className="schedule__summary manager-muted">
          {openDays
            ? `Рабочих дней: ${openDays} из 7.`
            : 'Без рабочих интервалов расписание не ограничивает бронирование. Ресурс можно бронировать круглосуточно с учётом блокировок.'}{' '}
          Время московское.
        </p>

        <ul className="schedule__days" inert={isSaving}>
          {week.map((day, weekday) => {
            const dayErrors = showErrors ? errors[weekday] : undefined
            const dayName = WEEKDAYS[weekday]
            return (
              <li
                key={dayName}
                className={`schedule-day ${day.open ? '' : 'schedule-day--closed'}`}
              >
                <div className="schedule-day__head">
                  <label className="schedule-day__toggle">
                    <input
                      type="checkbox"
                      checked={day.open}
                      onChange={(event) => toggleDay(weekday, event.target.checked)}
                    />
                    <span className="schedule-day__name">{dayName}</span>
                  </label>
                  {!day.open && (
                    <span className="schedule-day__off">
                      {openDays ? 'Выходной' : 'Без ограничений'}
                    </span>
                  )}
                  {day.open && (
                    <button
                      type="button"
                      className="schedule-link"
                      onClick={() => copyToAll(weekday)}
                      aria-label={`Скопировать расписание дня «${dayName}» на все дни`}
                    >
                      На все дни
                    </button>
                  )}
                </div>

                {day.open && (
                  <div className="schedule-day__ranges">
                    {day.ranges.map((range, index) => {
                      const error = dayErrors?.ranges[index]
                      const errorId = `schedule-${weekday}-${index}-error`
                      return (
                        <div key={index} className="schedule-range">
                          <div className="schedule-range__fields">
                            <input
                              type="time"
                              step="any"
                              value={range.start}
                              aria-label={`${dayName}: начало, интервал ${index + 1}`}
                              aria-invalid={Boolean(error && (!range.start || range.end))}
                              aria-describedby={error ? errorId : undefined}
                              onChange={(event) =>
                                setTime(weekday, index, 'start', event.target.value)
                              }
                            />
                            <span aria-hidden="true">–</span>
                            <input
                              type="time"
                              step="any"
                              value={range.end}
                              aria-label={`${dayName}: окончание, интервал ${index + 1}`}
                              aria-invalid={Boolean(error)}
                              aria-describedby={error ? errorId : undefined}
                              onChange={(event) =>
                                setTime(weekday, index, 'end', event.target.value)
                              }
                            />
                            <button
                              type="button"
                              className="schedule-link schedule-link--muted"
                              onClick={() => removeRange(weekday, index)}
                              aria-label={`Удалить интервал ${index + 1}, ${dayName}`}
                            >
                              Удалить
                            </button>
                          </div>
                          {error && (
                            <p className="schedule-error" id={errorId}>
                              {error}
                            </p>
                          )}
                        </div>
                      )
                    })}
                    {dayErrors?.day && <p className="schedule-error">{dayErrors.day}</p>}
                    <button
                      type="button"
                      className="schedule-link"
                      onClick={() => addRange(weekday)}
                    >
                      ＋ Добавить интервал
                    </button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>

        <div className="manager-actions schedule__actions">
          <button className="manager-button" type="submit" disabled={isSaving || !isDirty}>
            {isSaving ? 'Сохраняем…' : 'Сохранить расписание'}
          </button>
          <button
            className="manager-button manager-button--secondary"
            type="button"
            disabled={isSaving || !isDirty}
            onClick={() => {
              setWeek(saved)
              setShowErrors(false)
              setSaveError('')
              setNotice('')
            }}
          >
            Отменить изменения
          </button>
        </div>
      </form>
    </>
  )
}
