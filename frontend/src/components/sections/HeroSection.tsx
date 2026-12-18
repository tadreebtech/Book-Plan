import { CATALOG_CATEGORIES } from '../../data/catalog'
import { myBookings } from '../../services/clientBookings'
import type { SessionUser } from '../../services/session'
import { useQuery } from '../../features/client/useQuery'
import BookingsCard from '../bookings/BookingsCard'
import Button from '../ui/Button'
import Lines from '../ui/Lines'
import './HeroSection.css'

function Preview() {
  const { result, retry } = useQuery(myBookings)
  if (!result) return <p role="status">Загружаем бронирования…</p>
  if ('error' in result)
    return (
      <div role="alert">
        Не удалось загрузить бронирования. <Button onClick={retry}>Повторить</Button>
      </div>
    )
  return <BookingsCard items={result.data} />
}

export default function HeroSection({ user }: { user: SessionUser | null }) {
  return (
    <section className="hero">
      <div className="container hero__inner">
        <div className="hero__content">
          <p className="eyebrow">Единая платформа бронирования</p>
          <h1>
            <Lines lines={['Бронируйте', 'аудитории, столики', 'и номера']} />
          </h1>
          <p className="hero__lead">
            Найдите место, выберите время и укажите число гостей. Мы проверим доступность и сразу
            сообщим результат.
          </p>
          <div className="hero__actions">
            <Button href="#catalog">Найти ресурс</Button>
            {user ? (
              <Button variant="ghost" href="#my-bookings">
                Мои брони
              </Button>
            ) : (
              <Button variant="ghost" href="#register">
                Зарегистрироваться
              </Button>
            )}
          </div>
        </div>
        <div className="hero__panel">
          {user ? (
            <Preview />
          ) : (
            <div className="category-preview">
              {CATALOG_CATEGORIES.map((category) => (
                <a key={category.id} href={'#catalog?category=' + category.id}>
                  <img src={category.image} alt="" width="90" height="72" />
                  <strong>{category.title}</strong>
                  <span aria-hidden="true">→</span>
                </a>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
