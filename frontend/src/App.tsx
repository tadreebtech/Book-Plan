import { useEffect, useLayoutEffect, useState } from 'react'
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

  // При переходе из каталога нужная секция появляется только после отрисовки главной.
  useLayoutEffect(() => {
    if (isCatalog || hash === '#top') {
      window.scrollTo(0, 0)
    } else if (hash) {
      document.getElementById(hash.slice(1))?.scrollIntoView()
    }
  }, [hash, isCatalog])

  return (
    <div className="page" id="top">
      <Header hash={hash} />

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
