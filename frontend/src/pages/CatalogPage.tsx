import { useCallback, useState, type FormEvent } from 'react'
import CatalogCard from '../components/catalog/CatalogCard'
import Button from '../components/ui/Button'
import { CATALOG_CATEGORIES } from '../data/catalog'
import { searchListings, type Listing } from '../services/clientBookings'
import { RESOURCE_KIND_LABELS } from '../features/manager/resourceTypes'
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
  if (!result) return <p role="status">Загружаем каталог…</p>
  if ('error' in result)
    return (
      <div className="account-error" role="alert">
        Не удалось загрузить каталог. <Button onClick={retry}>Повторить</Button>
      </div>
    )
  const { results, count, page, page_size } = result.data
  const pages = Math.ceil(count / page_size)
  const filters = new URLSearchParams(query)
  function pageUrl(number: number) {
    const params = new URLSearchParams(filters)
    params.set('page', String(number))
    return '#catalog?' + params
  }
  if (page > 1 && page > pages)
    return (
      <div className="account-panel">
        <p role="status">Такой страницы больше нет.</p>
        <a className="account-link" href={pageUrl(1)}>
          К первой странице
        </a>
      </div>
    )
  if (!results.length)
    return (
      <div className="account-panel">
        {filters.get('search') || filters.get('category') ? (
          <>
            <p role="status">Ничего не найдено. Попробуйте другое название или категорию.</p>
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
      <p role="status" className="account-muted">
        Найдено ресурсов — {count}
      </p>
      <ul className="catalog__grid">
        {results.map((item) => (
          <li className="catalog-card" key={item.id}>
            <div className="catalog-card__body">
              <p className="eyebrow">{RESOURCE_KIND_LABELS[item.category]}</p>
              <h2 className="catalog-card__title">{item.title}</h2>
              <p className="catalog-card__text">Вместимость — {item.capacity}</p>
              <Button
                className="catalog-card__action"
                aria-label={`Забронировать «${item.title}»`}
                onClick={() => setSelected(item)}
              >
                Забронировать
              </Button>
            </div>
          </li>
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
  const params = new URLSearchParams(query)
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const filters = new URLSearchParams()
    for (const key of ['category', 'search']) {
      const value = String(fields.get(key) ?? '').trim()
      if (value) filters.set(key, value)
    }
    window.location.hash = filters.size
      ? '#catalog?' + filters
      : signedIn
        ? '#catalog'
        : '#login?next=%23catalog'
  }
  return (
    <section className="catalog" id="catalog">
      <div className="container">
        <h1 className="catalog__title">Место для ваших планов</h1>
        <p className="catalog__lead">
          {signedIn
            ? 'Ищите по названию или выберите категорию.'
            : 'Выберите категорию и войдите, чтобы посмотреть доступные ресурсы.'}
        </p>
        <form
          className="catalog-search account-form"
          role="search"
          aria-label="Поиск по каталогу"
          onSubmit={search}
        >
          <label>
            Название
            <input
              name="search"
              type="search"
              placeholder="Например, аудитория 101"
              maxLength={255}
              defaultValue={params.get('search') || ''}
            />
          </label>
          <label>
            Категория
            <select name="category" defaultValue={params.get('category') || ''}>
              <option value="">Все категории</option>
              {CATALOG_CATEGORIES.map((item) => (
                <option value={item.id} key={item.id}>
                  {item.title}
                </option>
              ))}
            </select>
          </label>
          <Button type="submit">Найти</Button>
          {query && (
            <Button variant="ghost" href="#catalog">
              Сбросить
            </Button>
          )}
        </form>
        {signedIn ? (
          <Results query={query} />
        ) : (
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
