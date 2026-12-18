import Button from '../ui/Button'
import Lines from '../ui/Lines'
import './CtaSection.css'

export default function CtaSection() {
  return (
    <section className="section section--white section--cta">
      <div className="container">
        <div className="cta">
          <h2>
            <Lines lines={['Начните с нужного', 'бронирования']} />
          </h2>

          <div>
            <p>Зарегистрируйтесь, чтобы отправлять запросы и следить за ответами поставщиков.</p>
            <div className="cta__actions">
              <Button variant="light" disabled title="Раздел в разработке">
                Зарегистрироваться
              </Button>
              <button type="button" className="cta__link" disabled title="Раздел в разработке">
                Уже есть аккаунт? Войти
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
