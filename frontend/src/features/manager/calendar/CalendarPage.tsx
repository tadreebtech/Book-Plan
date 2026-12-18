import { useEffect, useMemo, useState } from 'react'
import FullCalendar from '@fullcalendar/react'
import type { DatesSetArg, EventInput } from '@fullcalendar/core'
import ru from '@fullcalendar/core/locales/ru'
import dayGrid from '@fullcalendar/daygrid'
import timeGrid from '@fullcalendar/timegrid'
import luxon from '@fullcalendar/luxon3'
import interaction from '@fullcalendar/interaction'
import { calendarEvents } from '../../../services/managerCalendar'
import type { CalendarEvent, Period } from '../../../services/managerCalendar'
import { managerResources } from '../../../services/managerResources'
import { ManagerLoading } from '../ManagerAccess'
import { managerErrorMessage } from '../managerError'
import type { ManagerResource } from '../resourceTypes'
import './calendar.css'

const plugins = [dayGrid, timeGrid, luxon, interaction]
const timeFormat = { hour: '2-digit', minute: '2-digit', hour12: false } as const
const toolbar = { left: 'prev,next today', center: 'title', right: 'dayGridMonth,timeGridWeek' }

function asEvent(item: CalendarEvent): EventInput {
  return {
    id: `${item.type}:${item.id}`,
    title: `${item.resource_name} · ${item.title}`,
    start: item.start,
    end: item.end,
    classNames: [`calendar-${item.type}`, `calendar-${item.status}`],
    extendedProps: { item },
  }
}

function LoadError({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div role="alert" className="manager-notice manager-notice--error">
      <span>{message}</span>
      <button type="button" onClick={retry}>
        Повторить
      </button>
    </div>
  )
}

export default function CalendarPage() {
  const [resources, setResources] = useState<ManagerResource[]>()
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    managerResources(controller.signal).then(
      (items) => {
        if (!controller.signal.aborted) setResources(items)
      },
      (failure) => {
        if (!controller.signal.aborted) setError(managerErrorMessage(failure))
      },
    )
    return () => controller.abort()
  }, [attempt])

  if (error)
    return (
      <LoadError
        message={error}
        retry={() => {
          setError('')
          setAttempt((value) => value + 1)
        }}
      />
    )
  if (!resources) return <ManagerLoading />
  return <CalendarView resources={resources} />
}

interface EventResult {
  request: object
  events: EventInput[]
  error?: string
}

function CalendarView({ resources }: { resources: ManagerResource[] }) {
  const [period, setPeriod] = useState<Period>()
  const [resourceId, setResourceId] = useState<number>()
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState<EventResult>()
  const request = useMemo(() => ({ period, resourceId, revision }), [period, resourceId, revision])
  // Скрываем предыдущий результат сразу, даже если сеть проигнорировала отмену.
  const current = result?.request === request ? result : undefined
  const refresh = () => setRevision((value) => value + 1)

  useEffect(() => {
    if (!request.period) return
    const controller = new AbortController()
    calendarEvents(request.period, request.resourceId, controller.signal).then(
      (items) => {
        if (!controller.signal.aborted) setResult({ request, events: items.map(asEvent) })
      },
      (failure) => {
        if (!controller.signal.aborted)
          setResult({ request, events: [], error: managerErrorMessage(failure) })
      },
    )
    return () => controller.abort()
  }, [request])

  function showPeriod({ startStr, endStr }: DatesSetArg) {
    setPeriod((previous) =>
      previous?.start === startStr && previous.end === endStr
        ? previous
        : { start: startStr, end: endStr },
    )
  }

  return (
    <section className="manager-calendar">
      <div className="manager-heading">
        <div>
          <p className="eyebrow">Кабинет поставщика</p>
          <h1>Календарь</h1>
          <p>Бронирования и блокировки · Московское время</p>
        </div>
        <label className="manager-field">
          Ресурс
          <select
            value={resourceId ?? ''}
            onChange={(event) => setResourceId(Number(event.target.value) || undefined)}
          >
            <option value="">Все ресурсы</option>
            {resources.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} · №{item.id}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="calendar-panel">
        <div className="calendar-info">
          <span className="calendar-key calendar-booking">Бронирование</span>
          <span className="calendar-key calendar-block">Блокировка</span>
          <span role="status">
            {!current
              ? 'Загружаем события…'
              : !current.error && !current.events.length
                ? 'Нет событий за этот период'
                : ''}
          </span>
        </div>
        {current?.error && <LoadError message={current.error} retry={refresh} />}
        <FullCalendar
          plugins={plugins}
          locale={ru}
          timeZone="Europe/Moscow"
          firstDay={1}
          headerToolbar={toolbar}
          initialView="dayGridMonth"
          height="auto"
          views={{ timeGridWeek: { dayHeaderFormat: { weekday: 'short', day: 'numeric' } } }}
          slotLabelFormat={timeFormat}
          eventTimeFormat={timeFormat}
          eventDisplay="block"
          allDaySlot={false}
          nowIndicator
          dayMaxEvents={3}
          datesSet={showPeriod}
          events={current?.events ?? []}
        />
      </div>
    </section>
  )
}
