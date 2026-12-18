import { useEffect, useLayoutEffect, useState } from 'react'
import type { ReactElement } from 'react'
import Footer from './components/layout/Footer'
import Header from './components/layout/Header'
import ManagerAccess from './features/manager/ManagerAccess'
import ManagerPage from './features/manager/ManagerPage'
import { useSession } from './features/auth/useSession'
import AuthPage from './features/auth/AuthPage'
import MyBookings from './features/client/MyBookings'
import CatalogPage from './pages/CatalogPage'
import HomePage from './pages/HomePage'
import Button from './components/ui/Button'
import './styles/account.css'

function PublicApp(): ReactElement {
  const [hash, setHash] = useState(() => window.location.hash)
  const auth = useSession()
  const { session } = auth
  const [route, query = ''] = hash.split('?')
  const standalone = ['#login', '#register', '#catalog', '#my-bookings'].includes(route)
  useEffect(() => {
    const onHashChange = () => setHash(window.location.hash)
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  useLayoutEffect(() => {
    if (standalone || hash === '#top') window.scrollTo(0, 0)
    else if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
  }, [hash, standalone])

  function content() {
    if (!standalone) return <HomePage user={session.user} />
    if (session.status !== 'ready') return null
    if (route === '#login' || route === '#register') {
      if (session.user)
        return (
          <section className="account-page container">
            <h1>Вы вошли как {session.user.username}</h1>
            <Button href="#catalog">Перейти в каталог</Button>
          </section>
        )
      return (
        <AuthPage
          key={hash}
          register={route === '#register'}
          next={new URLSearchParams(query).get('next') || ''}
          signedIn={auth.signedIn}
        />
      )
    }
    if (!session.user && (route === '#my-bookings' || query))
      return <AuthPage key={hash} register={false} next={hash} signedIn={auth.signedIn} />
    if (route === '#catalog')
      return <CatalogPage key={hash} query={query} signedIn={!!session.user} />
    return <MyBookings />
  }

  return (
    <div className="page" id="top">
      <Header hash={hash} auth={auth} />
      <main>
        {auth.logoutError && (
          <p role="alert" className="account-error">
            {auth.logoutError}
          </p>
        )}
        {standalone && session.status === 'loading' && (
          <p className="container account-page" role="status">
            Проверяем сессию…
          </p>
        )}
        {session.status === 'error' && (
          <div className="container account-error" role="alert">
            Не удалось проверить сессию. <Button onClick={auth.retry}>Повторить</Button>
          </div>
        )}
        {content()}
      </main>
      <Footer />
    </div>
  )
}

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
