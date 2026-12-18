import { useEffect, useState } from 'react'
import CatalogCard from '../components/catalog/CatalogCard'
import Button from '../components/ui/Button'
import { CATALOG_CATEGORIES } from '../data/catalog'
import './CatalogPage.css'

type CatalogStatus = 'loading' | 'ready' | 'error'

const preview = import.meta.env.DEV
  ? new URLSearchParams(window.location.search).get('catalog')
  : null

export default function CatalogPage() {
  const [status, setStatus] = useState<CatalogStatus>(
    preview === 'error' || preview === 'loading' ? preview : 'ready',
  )

  useEffect(() => {
    if (status !== 'loading' || preview === 'loading') return

    const timer = window.setTimeout(() => setStatus('ready'), 350)
    return () => window.clearTimeout(timer)
  }, [status])

  return (
    <section className="catalog" id="catalog">
      <div className="container">
        <h1 className="catalog__title">Место для ваших планов</h1>
        <p className="catalog__lead">Выберите, что хотите забронировать</p>

        {status === 'loading' && (
          <div className="catalog__grid" aria-busy="true" aria-label="Загрузка каталога">
            {CATALOG_CATEGORIES.map((category) => (
              <div className="catalog-skeleton" key={category.id}>
                <div className="catalog-skeleton__media" />
                <div className="catalog-skeleton__body">
                  <span className="catalog-skeleton__line catalog-skeleton__line--title" />
                  <span className="catalog-skeleton__line" />
                  <span className="catalog-skeleton__line catalog-skeleton__line--short" />
                </div>
              </div>
            ))}
          </div>
        )}

        {status === 'error' && (
          <div className="catalog-error" role="alert">
            <p className="catalog-error__label">Ошибка загрузки</p>
            <h2 className="catalog-error__title">Не удалось загрузить каталог</h2>
            <p className="catalog-error__text">Попробуйте ещё раз.</p>
            <Button variant="primary" onClick={() => setStatus('loading')}>
              Повторить
            </Button>
          </div>
        )}

        {status === 'ready' && (
          <div className="catalog__grid">
            {CATALOG_CATEGORIES.map((category) => (
              <CatalogCard key={category.id} category={category} />
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
