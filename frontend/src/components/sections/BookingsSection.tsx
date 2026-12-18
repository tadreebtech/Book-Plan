import SectionHeader from '../ui/SectionHeader'
import Button from '../ui/Button'

export default function BookingsSection({ signedIn }: { signedIn: boolean }) {
  return (
    <section className="section section--white" id="bookings">
      <div className="container">
        <SectionHeader
          eyebrow="Личный кабинет"
          title="Ваши бронирования"
          lead="Проверяйте даты, число гостей и статус. Если планы изменились, отмените бронь в личном кабинете."
        />
        <Button href="#my-bookings">
          {signedIn ? 'Все мои брони' : 'Войти и посмотреть брони'}
        </Button>
      </div>
    </section>
  )
}
