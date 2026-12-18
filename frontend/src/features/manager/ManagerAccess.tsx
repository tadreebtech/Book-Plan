import type { ReactElement, ReactNode } from 'react'
import Logo from '../../components/ui/Logo'
import Button from '../../components/ui/Button'
import { managerErrorMessage } from './managerError'
import { isAccessError } from '../../services/api'
import { useSession } from '../auth/useSession'
import './manager-base.css'

interface ManagerAccessProps {
  children: ReactNode
}

/** Функция, показывающая загрузку без раскрытия защищённого содержимого */
export function ManagerLoading({ text = 'Загружаем ресурсы…' }: { text?: string }): ReactElement {
  return (
    <div className="manager-state" role="status" aria-live="polite" aria-busy="true">
      <span className="manager-spinner" aria-hidden="true" />
      <p>{text}</p>
    </div>
  )
}

/** Функция, предоставляющая оболочку кабинета только после серверной проверки роли */
export default function ManagerAccess({ children }: ManagerAccessProps): ReactElement {
  const pathname = window.location.pathname.replace(/\/+$/, '')
  const { session, retry, logout, leaving, logoutError } = useSession()
  const allowed = session.user?.role === 'MANAGER'
  const failed = session.status === 'error' && !isAccessError(session.error)
  const message =
    session.status === 'error'
      ? managerErrorMessage(session.error)
      : session.user
        ? 'Для этого раздела нужна роль поставщика.'
        : 'Войдите в аккаунт поставщика.'

  return (
    <div className="manager-shell">
      <a className="manager-skip" href="#manager-content">
        Перейти к содержимому
      </a>
      <header className="manager-header">
        <div className="manager-container manager-header__inner">
          <Logo href="/" />
          <nav aria-label="Кабинет поставщика">
            <a
              href="/manager/resources"
              aria-current={
                pathname === '/manager' || pathname.startsWith('/manager/resources')
                  ? 'page'
                  : undefined
              }
            >
              Мои ресурсы
            </a>
            <a
              href="/manager/bookings"
              aria-current={pathname === '/manager/bookings' ? 'page' : undefined}
            >
              Бронирования
            </a>
            <a
              href="/manager/calendar"
              aria-current={pathname === '/manager/calendar' ? 'page' : undefined}
            >
              Календарь
            </a>
          </nav>
          {session.user && (
            <Button
              variant="ghost"
              size="sm"
              className="manager-signout"
              disabled={leaving}
              onClick={logout}
            >
              {leaving ? 'Выходим…' : 'Выйти'}
            </Button>
          )}
        </div>
      </header>
      <main id="manager-content" className="manager-container manager-content" tabIndex={-1}>
        {logoutError && <p role="alert">{logoutError}</p>}
        {session.status === 'loading' && <ManagerLoading text="Проверяем доступ…" />}
        {allowed && children}
        {session.status !== 'loading' && !allowed && (
          <section className="manager-state" role="alert">
            <h1>{!failed ? 'Доступ только поставщикам' : 'Не удалось проверить доступ'}</h1>
            <p>{message}</p>
            <div className="manager-actions">
              {session.status === 'ready' && !session.user ? (
                <a
                  className="manager-button"
                  href={'/#login?' + new URLSearchParams({ next: pathname })}
                >
                  Войти
                </a>
              ) : (
                <button className="manager-button" type="button" onClick={retry}>
                  Повторить
                </button>
              )}
              <a className="manager-button manager-button--secondary" href="/">
                На главную
              </a>
            </div>
          </section>
        )}
      </main>
    </div>
  )
}
