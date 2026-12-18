import { useEffect, useState } from 'react'
import type { ReactElement, ReactNode } from 'react'
import logoMark from '../../assets/logo-mark.svg'
import { managerErrorMessage } from './managerError'
import { isAccessError } from '../../services/api'
import { currentUser } from '../../services/session'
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
  const [access, setAccess] = useState<'loading' | 'allowed' | 'denied' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [message, setMessage] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    let isCurrent = true
    currentUser(controller.signal).then(
      (user) => {
        if (!isCurrent) return
        if (user?.role === 'MANAGER') {
          setAccess('allowed')
          return
        }
        setMessage(
          user ? 'Для этого раздела нужна роль поставщика.' : 'Войдите в аккаунт поставщика.',
        )
        setAccess('denied')
      },
      (error: unknown) => {
        if (!isCurrent) return
        setMessage(managerErrorMessage(error))
        setAccess(isAccessError(error) ? 'denied' : 'error')
      },
    )
    return () => {
      isCurrent = false
      controller.abort()
    }
  }, [attempt])

  return (
    <div className="manager-shell">
      <a className="manager-skip" href="#manager-content">
        Перейти к содержимому
      </a>
      <header className="manager-header">
        <div className="manager-container manager-header__inner">
          <a href="/" className="manager-brand" aria-label="Book&Plan — на главную">
            <img src={logoMark} width="28" height="32" alt="" />
            Book&amp;Plan
          </a>
          <nav aria-label="Кабинет поставщика">
            <a
              href="/manager/resources"
              aria-current={pathname.startsWith('/manager/resources') ? 'page' : undefined}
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
          <span className="manager-header__label">Кабинет поставщика</span>
        </div>
      </header>
      <main id="manager-content" className="manager-container manager-content" tabIndex={-1}>
        {access === 'loading' && <ManagerLoading text="Проверяем доступ…" />}
        {access === 'allowed' && children}
        {(access === 'denied' || access === 'error') && (
          <section className="manager-state" role="alert">
            <h1>
              {access === 'denied' ? 'Доступ только поставщикам' : 'Не удалось проверить доступ'}
            </h1>
            <p>{message}</p>
            <div className="manager-actions">
              <button
                className="manager-button"
                type="button"
                onClick={() => {
                  setAccess('loading')
                  setAttempt((value) => value + 1)
                }}
              >
                Повторить
              </button>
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
