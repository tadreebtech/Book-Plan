import Button from '../ui/Button'
import Lines from '../ui/Lines'
import './CtaSection.css'

export default function CtaSection({ signedIn }: { signedIn: boolean }) {
  return (
    <section className="section section--white section--cta">
      <div className="container">
        <div className="cta">
          <h2>
            <Lines lines={['Начните с нужного', 'бронирования']} />
          </h2>

          <div>
            <p>
              {signedIn
                ? 'Выберите ресурс в каталоге и укажите удобное время.'
                : 'Зарегистрируйтесь, чтобы бронировать места и управлять своими бронями.'}
            </p>
            <div className="cta__actions">
              <Button variant="light" href={signedIn ? '#catalog' : '#register'}>
                {signedIn ? 'Открыть каталог' : 'Зарегистрироваться'}
              </Button>
              {!signedIn && (
                <a className="cta__link" href="#login">
                  Уже есть аккаунт? Войти
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
