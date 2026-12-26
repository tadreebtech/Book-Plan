import { useEffect, useState } from 'react'
import type { ReactElement } from 'react'
import { managerErrorMessage } from './managerError'
import { isAccessError } from '../../services/api'
import { hideManagerResource, managerResources } from '../../services/managerResources'
import { ManagerLoading } from './ManagerAccess'
import type { ManagerResource } from './resourceTypes'
import {
  MODERATION_LABELS,
  RESOURCE_KIND_LABELS,
  resourcePrice,
  resourceVisibility,
  VISIBILITY_LABELS,
} from './resourceTypes'
import './resource-list.css'

const PAGE_SIZE = 12

/** Функция, показывающая собственные ресурсы с поиском, фильтрами и скрытием */
export default function ResourceListPage(): ReactElement {
  const [resources, setResources] = useState<ManagerResource[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState('')
  const [isDenied, setIsDenied] = useState(false)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [visibility, setVisibility] = useState('')
  const [page, setPage] = useState(1)
  const [pendingId, setPendingId] = useState<number | null>(null)
  const [notice, setNotice] = useState(() => {
    const saved = new URLSearchParams(window.location.search).get('saved')
    return saved === 'created'
      ? 'Ресурс создан.'
      : saved === 'updated'
        ? 'Изменения сохранены.'
        : ''
  })

  useEffect(() => {
    const controller = new AbortController()
    managerResources(controller.signal).then(
      (items) => {
        if (controller.signal.aborted) return
        setResources(items)
        setState('ready')
      },
      (failure: unknown) => {
        if (controller.signal.aborted) return
        setError(managerErrorMessage(failure))
        setIsDenied(isAccessError(failure))
        setState('error')
      },
    )
    return () => controller.abort()
  }, [attempt])

  /** Функция, запрашивающая подтверждение и скрывающая выбранный собственный ресурс */
  async function hideResource(resource: ManagerResource): Promise<void> {
    if (pendingId !== null || !window.confirm(`Скрыть ресурс «${resource.name}»?`)) return
    setPendingId(resource.id)
    setError('')
    try {
      await hideManagerResource(resource.id)
      setResources((items) =>
        items.map((item) => (item.id === resource.id ? { ...item, is_active: false } : item)),
      )
      setNotice(`Ресурс «${resource.name}» скрыт.`)
    } catch (failure) {
      setError(managerErrorMessage(failure))
      if (isAccessError(failure)) {
        setIsDenied(true)
        setState('error')
      }
    } finally {
      setPendingId(null)
    }
  }

  const search = query.trim().toLocaleLowerCase('ru-RU')
  const categories = new Map<number, string>()
  for (const item of resources) {
    if (item.category !== null)
      categories.set(item.category, item.category_name || `Категория №${item.category}`)
  }
  const filtered = resources.filter((resource) => {
    const matchesCategory =
      !category ||
      (category === 'none' ? resource.category === null : String(resource.category) === category)
    return (
      resource.name.toLocaleLowerCase('ru-RU').includes(search) &&
      matchesCategory &&
      (!visibility || resourceVisibility(resource) === visibility)
    )
  })
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const visible = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const hasFilters = Boolean(query || category || visibility)

  return (
    <>
      <div className="manager-heading">
        <div>
          <p className="eyebrow">Ваше пространство</p>
          <h1>Мои ресурсы</h1>
          <p>Управляйте помещениями, столиками и номерами в одном месте.</p>
        </div>
        {!isDenied && (
          <a className="manager-button" href="/manager/resources/new">
            <span aria-hidden="true">＋</span> Создать ресурс
          </a>
        )}
      </div>

      {notice && (
        <div className="manager-notice" role="status">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} aria-label="Закрыть уведомление">
            Закрыть
          </button>
        </div>
      )}

      {state === 'loading' && <ManagerLoading />}
      {state === 'error' && (
        <section className="manager-state" role="alert">
          <h2>{isDenied ? 'Доступ к ресурсам закрыт' : 'Не удалось загрузить ресурсы'}</h2>
          <p>{error}</p>
          <button
            className="manager-button"
            type="button"
            onClick={() => {
              setState('loading')
              setError('')
              setIsDenied(false)
              setAttempt((value) => value + 1)
            }}
          >
            Повторить
          </button>
        </section>
      )}

      {state === 'ready' && (
        <>
          <form
            className="resource-filters"
            role="search"
            onSubmit={(event) => event.preventDefault()}
          >
            <label className="manager-field resource-filters__search">
              Поиск по названию
              <input
                type="search"
                value={query}
                placeholder="Например, аудитория 101"
                onChange={(event) => {
                  setQuery(event.target.value)
                  setPage(1)
                }}
              />
            </label>
            <label className="manager-field">
              Категория
              <select
                value={category}
                onChange={(event) => {
                  setCategory(event.target.value)
                  setPage(1)
                }}
              >
                <option value="">Все категории</option>
                {[...categories]
                  .sort((a, b) => a[1].localeCompare(b[1], 'ru', { numeric: true }))
                  .map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                <option value="none">Без категории</option>
              </select>
            </label>
            <label className="manager-field">
              Статус
              <select
                value={visibility}
                onChange={(event) => {
                  setVisibility(event.target.value)
                  setPage(1)
                }}
              >
                <option value="">Все статусы</option>
                <option value="active">Активные</option>
                <option value="hidden">Скрытые</option>
                <option value="archived">В архиве</option>
              </select>
            </label>
          </form>

          <div className="resource-results">
            <p className="manager-muted" role="status">
              Найдено ресурсов: {filtered.length}
            </p>
            {hasFilters && (
              <button
                className="resource-reset"
                type="button"
                onClick={() => {
                  setQuery('')
                  setCategory('')
                  setVisibility('')
                  setPage(1)
                }}
              >
                Сбросить фильтры
              </button>
            )}
          </div>

          {error && (
            <div className="manager-notice manager-notice--error" role="alert">
              {error}
            </div>
          )}

          {!filtered.length ? (
            <section className="manager-state">
              <h2>{resources.length ? 'Ничего не найдено' : 'Здесь появятся ваши ресурсы'}</h2>
              <p>
                {resources.length
                  ? 'Попробуйте другое название или сбросьте фильтры.'
                  : 'Создайте первый ресурс, чтобы начать принимать бронирования.'}
              </p>
              {!resources.length && (
                <a className="manager-button" href="/manager/resources/new">
                  Создать ресурс
                </a>
              )}
            </section>
          ) : (
            <ul className="resource-grid">
              {visible.map((resource) => (
                <li key={resource.id}>
                  <article className="resource-card" aria-labelledby={`resource-${resource.id}`}>
                    <div className="resource-card__top">
                      <span className="resource-kind">{RESOURCE_KIND_LABELS[resource.kind]}</span>
                      <span className="resource-status" data-status={resourceVisibility(resource)}>
                        {VISIBILITY_LABELS[resourceVisibility(resource)]}
                      </span>
                    </div>
                    <h2 id={`resource-${resource.id}`}>{resource.name}</h2>
                    {resource.address && (
                      <p className="resource-card__address">{resource.address}</p>
                    )}
                    <dl className="resource-details">
                      <div>
                        <dt>Категория</dt>
                        <dd>
                          {resource.category === null
                            ? 'Не указана'
                            : categories.get(resource.category)}
                        </dd>
                      </div>
                      <div>
                        <dt>Цена</dt>
                        <dd>{resourcePrice(resource.price)}</dd>
                      </div>
                      <div>
                        <dt>Вместимость</dt>
                        <dd>{resource.capacity}</dd>
                      </div>
                    </dl>
                    <p
                      className="resource-moderation"
                      title={resource.rejection_reason || undefined}
                    >
                      Модерация: {MODERATION_LABELS[resource.moderation_status]}
                    </p>
                    <div className="resource-card__actions">
                      <a
                        className="manager-button manager-button--secondary"
                        href={`/manager/resources/${resource.id}/edit`}
                        aria-label={`Редактировать «${resource.name}»`}
                      >
                        Редактировать
                      </a>
                      <a
                        className="manager-button manager-button--secondary"
                        href={`/manager/resources/${resource.id}/schedule`}
                        aria-label={`Часы работы «${resource.name}»`}
                      >
                        Часы работы
                      </a>
                      <a
                        className="manager-button manager-button--secondary"
                        href={`/manager/resources/${resource.id}/blocks`}
                        aria-label={`Блокировки «${resource.name}»`}
                      >
                        Блокировки
                      </a>
                      <button
                        className="resource-hide"
                        type="button"
                        disabled={pendingId !== null || resourceVisibility(resource) !== 'active'}
                        onClick={() => void hideResource(resource)}
                        aria-label={`Скрыть «${resource.name}»`}
                      >
                        {pendingId === resource.id ? 'Скрываем…' : 'Скрыть'}
                      </button>
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          )}

          {pageCount > 1 && (
            <nav className="resource-pagination" aria-label="Страницы ресурсов">
              <button
                className="manager-button manager-button--secondary"
                type="button"
                disabled={currentPage === 1}
                onClick={() => setPage(currentPage - 1)}
              >
                Назад
              </button>
              <span>
                Страница {currentPage} из {pageCount}
              </span>
              <button
                className="manager-button manager-button--secondary"
                type="button"
                disabled={currentPage === pageCount}
                onClick={() => setPage(currentPage + 1)}
              >
                Далее
              </button>
            </nav>
          )}
        </>
      )}
    </>
  )
}
