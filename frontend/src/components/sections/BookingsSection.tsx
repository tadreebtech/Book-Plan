import BookingsCard from '../bookings/BookingsCard'
import Lines from '../ui/Lines'
import SectionHeader from '../ui/SectionHeader'

export default function BookingsSection() {
  return (
    <section className="section section--white" id="bookings">
      <div className="container">
        <SectionHeader
          eyebrow="После отправки запроса"
          title={<Lines lines={['Ваши бронирования:', 'даты, детали и статусы']} />}
          lead="Проверяйте, что вы выбрали, на какое время отправили запрос и получили ли ответ поставщика."
        />

        <BookingsCard variant="wide" />
      </div>
    </section>
  )
}
