import { useState } from 'react'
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

export default function Header({ isCatalog }: { isCatalog: boolean }) {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const isActive = (href: string) => isCatalog && href === '#catalog'

  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <Logo variant={isCatalog ? 'badge' : undefined} />

        {/* Clicking "Каталог" navigates to #catalog and shows the catalog homepage. */}
        <nav className="nav" aria-label="Основная навигация">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className={isActive(link.href) ? 'is-active' : undefined}
              aria-current={isActive(link.href) ? 'page' : undefined}
              onClick={() => setIsMenuOpen(false)}
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="header-actions">
          <AuthActions />

          <button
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
                {NAV_LINKS.map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    className={`mobile-nav__link ${isActive(link.href) ? 'is-active' : ''}`}
                    aria-current={isActive(link.href) ? 'page' : undefined}
                    onClick={() => setIsMenuOpen(false)}
                  >
                    {link.label}
                  </a>
                ))}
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
