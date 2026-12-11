/**
 * App — application shell.
 *
 * Holds the layout chrome shared by every page (header, footer, page wrapper).
 * Page content lives in `src/pages/`.
 *
 * Lightweight hash routing keeps the landing page intact:
 *   #catalog      → CatalogPage
 *   anything else → HomePage (with in-page anchor scrolling)
 */

import { useEffect, useState } from 'react'
import Footer from './components/layout/Footer'
import Header from './components/layout/Header'
import CatalogPage from './pages/CatalogPage'
import HomePage from './pages/HomePage'

export default function App() {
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
