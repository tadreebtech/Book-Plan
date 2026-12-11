/**
 * App — application shell.
 *
 * Holds the layout chrome shared by every page (header, footer, page wrapper).
 * Page content lives in `src/pages/`.
 *
 * Manager pages live under `/manager/` and are matched by `src/features/manager/routes/`.
 *
 * Lightweight hash routing keeps the landing page intact:
 *   #catalog      → CatalogPage
 *   anything else → HomePage (with in-page anchor scrolling)
 */

import { useEffect, useState } from 'react'
import type { ReactElement } from 'react'
import Footer from './components/layout/Footer'
import Header from './components/layout/Header'
import ManagerAccess from './features/manager/ManagerAccess'
import type { ManagerRoute } from './features/manager/managerRoute'
import CatalogPage from './pages/CatalogPage'
import HomePage from './pages/HomePage'

const managerRoutes = import.meta.glob<{ default: ManagerRoute }>(
  './features/manager/routes/*.ts',
  { eager: true },
)

/** Функция, показывающая публичные страницы: главную и каталог по hash-адресу */
function PublicApp(): ReactElement {
  const [hash, setHash] = useState(() => window.location.hash)

  useEffect(() => {
    const onHashChange = () => setHash(window.location.hash)
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const isCatalog = hash === '#catalog'

  useEffect(() => {
    if (isCatalog) {
      window.scrollTo(0, 0)
      return
    }

    if (!hash || hash === '#top') return

    const id = hash.slice(1)
    const timer = window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
    }, 0)

    return () => window.clearTimeout(timer)
  }, [hash, isCatalog])

  return (
    <div className="page" id="top">
      <Header />

      <main>{isCatalog ? <CatalogPage /> : <HomePage />}</main>

      <Footer />
    </div>
  )
}

/** Функция, открывающая страницы кабинета менеджера или публичные страницы */
export default function App(): ReactElement {
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/'
  const route = Object.values(managerRoutes).find((item) => item.default.matches(pathname))?.default
  if (route) {
    const Page = route.Page
    return (
      <ManagerAccess>
        <Page key={pathname} />
      </ManagerAccess>
    )
  }

  if (pathname.startsWith('/manager/')) {
    return (
      <ManagerAccess>
        <section className="manager-state">
          <h1>Страница не найдена</h1>
          <p>Проверьте адрес или вернитесь к своим ресурсам.</p>
          <a className="manager-button" href="/manager/resources">
            Мои ресурсы
          </a>
        </section>
      </ManagerAccess>
    )
  }

  return <PublicApp />
}
