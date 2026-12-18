import { useEffect, useState } from 'react'
import type { ReactElement } from 'react'
import Footer from './components/layout/Footer'
import Header from './components/layout/Header'
import ManagerAccess from './features/manager/ManagerAccess'
import ManagerPage from './features/manager/ManagerPage'
import CatalogPage from './pages/CatalogPage'
import HomePage from './pages/HomePage'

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
      <Header isCatalog={isCatalog} />

      <main>{isCatalog ? <CatalogPage /> : <HomePage />}</main>

      <Footer />
    </div>
  )
}

/** Функция, открывающая страницы кабинета менеджера или публичные страницы */
export default function App(): ReactElement {
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/'
  if (pathname === '/manager' || pathname.startsWith('/manager/')) {
    return (
      <ManagerAccess>
        <ManagerPage key={pathname} pathname={pathname} />
      </ManagerAccess>
    )
  }

  return <PublicApp />
}
