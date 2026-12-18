import { lazy, Suspense } from 'react'
import { ManagerLoading } from './ManagerAccess'
import ResourceFormPage from './ResourceFormPage'
import ResourceListPage from './ResourceListPage'
import SchedulePage from './SchedulePage'

const BookingsPage = lazy(() => import('./bookings/BookingsPage'))
const CalendarPage = lazy(() => import('./calendar/CalendarPage'))
const BlocksPage = lazy(() => import('./BlocksPage'))

export default function ManagerPage({ pathname }: { pathname: string }) {
  if (pathname === '/manager/bookings') {
    return (
      <Suspense fallback={<ManagerLoading text="Открываем бронирования…" />}>
        <BookingsPage />
      </Suspense>
    )
  }
  if (pathname === '/manager/calendar') {
    return (
      <Suspense fallback={<ManagerLoading text="Открываем календарь…" />}>
        <CalendarPage />
      </Suspense>
    )
  }
  if (pathname === '/manager' || pathname === '/manager/resources') return <ResourceListPage />
  if (pathname === '/manager/resources/new') return <ResourceFormPage resourceId={null} />

  const match = pathname.match(/^\/manager\/resources\/([1-9]\d*)\/(edit|schedule|blocks)$/)
  if (match) {
    const resourceId = Number(match[1])
    if (Number.isSafeInteger(resourceId)) {
      if (match[2] === 'edit') return <ResourceFormPage resourceId={resourceId} />
      if (match[2] === 'schedule') return <SchedulePage resourceId={resourceId} />
      return (
        <Suspense fallback={<ManagerLoading text="Загружаем блокировки…" />}>
          <BlocksPage key={resourceId} resourceId={resourceId} />
        </Suspense>
      )
    }
  }

  return (
    <section className="manager-state">
      <h1>Страница не найдена</h1>
      <p>Проверьте адрес или вернитесь к своим ресурсам.</p>
      <a className="manager-button" href="/manager/resources">
        Мои ресурсы
      </a>
    </section>
  )
}
