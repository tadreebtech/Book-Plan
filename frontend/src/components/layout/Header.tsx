import { useEffect, useRef, useState } from 'react'
import { NAV_LINKS } from '../../data/navigation'
import Button from '../ui/Button'
import Logo from '../ui/Logo'
import type { SessionControls } from '../../features/auth/useSession'
import './Header.css'

function AuthActions({ auth, hash }: { auth?: SessionControls; hash: string }) {
  const user = auth?.session.user
  if (user && auth)
    return (
      <>
        {user.role === 'MANAGER' && (
          <Button variant="ghost" size="sm" href="/manager/resources">
            Кабинет поставщика
          </Button>
        )}
        <Button size="sm" href="#my-bookings">
          Мои брони
        </Button>
        <Button variant="ghost" size="sm" onClick={auth.logout} disabled={auth.leaving}>
          Выйти
        </Button>
      </>
    )
  const [route, query] = hash.split('?')
  const target =
    route === '#catalog' || route === '#my-bookings'
      ? hash
      : route === '#login' || route === '#register'
        ? new URLSearchParams(query).get('next')
        : null
  const next = target ? '?' + new URLSearchParams({ next: target }) : ''
  return (
    <>
      <Button variant="ghost" size="sm" href={'#login' + next}>
        Войти
      </Button>
      <Button size="sm" href={'#register' + next}>
        Зарегистрироваться
      </Button>
    </>
  )
}

export default function Header({ hash, auth }: { hash: string; auth?: SessionControls }) {
  const isCatalog = hash.split('?')[0] === '#catalog'
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  const actions = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!isMenuOpen) return
    const mobile = window.matchMedia('(max-width: 1180px)')
    const close = () => setIsMenuOpen(false)
    function closeOutside(event: Event) {
      if (event.target instanceof Node && !actions.current?.contains(event.target)) close()
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        close()
        toggle.current?.focus()
      }
    }
    mobile.addEventListener('change', close)
    window.addEventListener('hashchange', close)
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('focusin', closeOutside)
    return () => {
      mobile.removeEventListener('change', close)
      window.removeEventListener('hashchange', close)
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('focusin', closeOutside)
    }
  }, [isMenuOpen])

  function navigation(mobile: boolean) {
    // В каталоге не отвлекаем ссылками на разделы главной.
    const links = isCatalog ? NAV_LINKS.filter(({ href }) => href === '#catalog') : NAV_LINKS
    return links.map(({ href, label }) => (
      <a
        key={href}
        href={href}
        className={mobile ? 'mobile-nav__link' : undefined}
        aria-current={href === hash.split('?')[0] ? (isCatalog ? 'page' : 'location') : undefined}
        onClick={() => setIsMenuOpen(false)}
      >
        {label}
      </a>
    ))
  }

  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <Logo />

        <nav className="nav" aria-label="Основная навигация">
          {navigation(false)}
        </nav>

        <div className="header-actions" ref={actions}>
          <AuthActions auth={auth} hash={hash} />

          <button
            ref={toggle}
            type="button"
            className={`menu-toggle ${isMenuOpen ? 'menu-toggle--open' : ''}`}
            aria-expanded={isMenuOpen}
            aria-controls={isMenuOpen ? 'mobile-menu' : undefined}
            onClick={() => setIsMenuOpen((prev) => !prev)}
          >
            Меню
          </button>

          {isMenuOpen && (
            <div className="mobile-menu" id="mobile-menu">
              <nav className="mobile-nav" aria-label="Навигация (мобильное меню)">
                {navigation(true)}
              </nav>

              <div className="mobile-actions">
                <AuthActions auth={auth} hash={hash} />
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
