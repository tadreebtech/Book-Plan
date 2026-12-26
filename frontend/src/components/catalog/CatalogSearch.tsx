import { useState, type FormEvent } from 'react'
import { CATALOG_CATEGORIES } from '../../data/catalog'
import Button from '../ui/Button'
import './CatalogSearch.css'

export default function CatalogSearch({ query, signedIn }: { query: string; signedIn: boolean }) {
  const [open, setOpen] = useState(false)
  const params = new URLSearchParams(query)
  const filtered = params.get('search') || params.get('category')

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
    <form
      className="catalog-search account-form"
      role="search"
      aria-label="Поиск по каталогу"
      onSubmit={search}
    >
      <label htmlFor="catalog-search-input">Поиск</label>
      <div className="catalog-search__row">
        <div className="catalog-search__field">
          <input
            id="catalog-search-input"
            name="search"
            type="search"
            placeholder="Название или описание"
            maxLength={255}
            defaultValue={params.get('search') || ''}
          />
          <button type="submit" className="catalog-search__submit" aria-label="Найти">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              width="20"
              height="20"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-4-4" />
            </svg>
          </button>
        </div>
        <Button
          variant="ghost"
          className="catalog-search__toggle"
          aria-expanded={open}
          aria-controls="catalog-filters"
          onClick={() => setOpen((value) => !value)}
        >
          Фильтры
        </Button>
      </div>

      {/* Скрытая панель остаётся в форме, чтобы категория не терялась при поиске. */}
      <div className="catalog-search__filters" id="catalog-filters" hidden={!open}>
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
        <Button type="submit">Применить</Button>
        {filtered && (
          <Button variant="ghost" href="#catalog">
            Сбросить
          </Button>
        )}
      </div>
    </form>
  )
}
