import { useEffect, useRef, useState } from 'react'
import { NAV_LINKS } from '../../data/navigation'
import Button from '../ui/Button'
import Logo from '../ui/Logo'
import './Header.css'

function AuthActions() {
  return (
    <>
      <Button variant="ghost" size="sm" disabled title="Раздел в разработке">
        Войти
      </Button>
      <Button variant="primary" size="sm" disabled title="Раздел в разработке">
        Зарегистрироваться
      </Button>
    </>
  )
}

export default function Header({ hash }: { hash: string }) {
  const isCatalog = hash === '#catalog'
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  const actions = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!isMenuOpen) return
    const mobile = window.matchMedia('(max-width: 1080px)')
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
    return NAV_LINKS.map(({ href, label }) => (
      <a
        key={href}
        href={href}
        className={mobile ? 'mobile-nav__link' : undefined}
        aria-current={href === hash ? (isCatalog ? 'page' : 'location') : undefined}
        onClick={() => setIsMenuOpen(false)}
      >
        {label}
      </a>
    ))
  }

  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <Logo variant={isCatalog ? 'badge' : undefined} />

        <nav className="nav" aria-label="Основная навигация">
          {navigation(false)}
        </nav>

        <div className="header-actions" ref={actions}>
          <AuthActions />

          <button
            ref={toggle}
            type="button"
            className={`menu-toggle ${isMenuOpen ? 'menu-toggle--open' : ''}`}
            aria-expanded={isMenuOpen}
            aria-controls="mobile-menu"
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
                <AuthActions />
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
