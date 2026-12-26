import { useCallback, useState } from 'react'
import CatalogCard from '../components/catalog/CatalogCard'
import CatalogSearch from '../components/catalog/CatalogSearch'
import ListingCard from '../components/catalog/ListingCard'
import Button from '../components/ui/Button'
import { CATALOG_CATEGORIES, catalogCategory } from '../data/catalog'
import { searchListings, type Listing } from '../services/clientBookings'
import { useQuery } from '../features/client/useQuery'
import BookingForm from '../features/client/BookingForm'
import './CatalogPage.css'

function Results({ query }: { query: string }) {
  const request = useCallback(
    (signal: AbortSignal) => searchListings(new URLSearchParams(query), signal),
    [query],
  )
  const { result, retry } = useQuery(request)
  const [selected, setSelected] = useState<Listing>()
  if (!result)
    return (
      <p role="status" className="catalog__state">
        Загружаем каталог…
      </p>
    )
  if ('error' in result)
    return (
      <div className="account-error catalog__state" role="alert">
        Не удалось загрузить каталог. <Button onClick={retry}>Повторить</Button>
      </div>
    )
  const { results, count, page, page_size } = result.data
  const pages = Math.ceil(count / page_size)
  const filters = new URLSearchParams(query)
  const showKind = !catalogCategory(filters.get('category'))
  function pageUrl(number: number) {
    const params = new URLSearchParams(filters)
    params.set('page', String(number))
    return '#catalog?' + params
  }
  if (page > 1 && page > pages)
    return (
      <div className="account-panel catalog__state">
        <p role="status">Такой страницы больше нет.</p>
        <a className="account-link" href={pageUrl(1)}>
          К первой странице
        </a>
      </div>
    )
  if (!results.length)
    return (
      <div className="account-panel catalog__state">
        {filters.get('search') || filters.get('category') ? (
          <>
            <p role="status">Ничего не найдено. Попробуйте изменить запрос или категорию.</p>
            <a className="account-link" href="#catalog">
              Сбросить фильтры
            </a>
          </>
        ) : (
          <>
            <p role="status">Ничего не найдено. В каталоге пока нет доступных ресурсов.</p>
            <Button variant="ghost" onClick={retry}>
              Обновить каталог
            </Button>
          </>
        )}
      </div>
    )
  return (
    <>
      <div className="catalog__results-head">
        <h2>Доступные варианты</h2>
        <p role="status">Найдено ресурсов — {count}</p>
      </div>
      <ul className="catalog__grid">
        {results.map((item) => (
          <ListingCard
            key={item.id}
            item={item}
            showKind={showKind}
            onSelect={() => setSelected(item)}
          />
        ))}
      </ul>
      {pages > 1 && (
        <nav className="account-pagination" aria-label="Страницы каталога">
          {page > 1 && (
            <Button variant="ghost" href={pageUrl(page - 1)}>
              Назад
            </Button>
          )}
          <span>
            {page} из {pages}
          </span>
          {page < pages && (
            <Button variant="ghost" href={pageUrl(page + 1)}>
              Далее
            </Button>
          )}
        </nav>
      )}
      {selected && <BookingForm item={selected} close={() => setSelected(undefined)} />}
    </>
  )
}

export default function CatalogPage({ query, signedIn }: { query: string; signedIn: boolean }) {
  const category = catalogCategory(new URLSearchParams(query).get('category'))
  return (
    <section className="catalog" id="catalog">
      <div className="container">
        {category && (
          <a className="catalog__back" href="#catalog">
            <span aria-hidden="true">‹ </span>Каталог
          </a>
        )}
        <h1 className="catalog__title">{category?.title ?? 'Место для ваших планов'}</h1>
        <p className="catalog__lead">
          {category?.description ??
            (signedIn
              ? 'Ищите по названию и описанию или выберите категорию.'
              : 'Выберите категорию и войдите, чтобы посмотреть доступные ресурсы.')}
        </p>
        <CatalogSearch query={query} signedIn={signedIn} />
        {signedIn ? (
          <Results query={query} />
        ) : (
          <div className="catalog__grid">
            {CATALOG_CATEGORIES.map((item) => (
              <CatalogCard key={item.id} category={item} />
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
