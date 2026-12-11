import Footer from './components/layout/Footer'
import Header from './components/layout/Header'
import HomePage from './pages/HomePage'
import ManagerAccess from './features/manager/ManagerAccess'
import type { ManagerRoute } from './features/manager/managerRoute'
import type { ReactElement } from 'react'

const managerRoutes = import.meta.glob<{ default: ManagerRoute }>(
  './features/manager/routes/*.ts',
  { eager: true },
)

/** Функция, открывающая страницы кабинета или публичную главную страницу */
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

  return (
    <div className="page" id="top">
      <Header />

      <main>
        <HomePage />
      </main>

      <Footer />
    </div>
  )
}
