import { catalogCategory } from '../../data/catalog'
import type { Listing } from '../../services/clientBookings'
import { capacityLabel } from './listingLabels'

export default function ResourceDetails({ item }: { item: Listing }) {
  return (
    <div className="booking-dialog__info">
      <img className="booking-dialog__photo" src={catalogCategory(item.category)?.image} alt="" />
      <section className="booking-dialog__block">
        <h3>О ресурсе</h3>
        {/* Текст поставщика выводится как есть, переносы строк сохраняет CSS. */}
        <p className={item.description ? 'booking-dialog__description' : undefined}>
          {item.description || 'Описание пока не добавлено.'}
        </p>
        <p>{[capacityLabel(item), ...item.equipment].join(' · ')}</p>
      </section>
      <section className="booking-dialog__block">
        <h3>Условия</h3>
        <p>Бронируйте в пределах графика работы и вместимости.</p>
        <p>Отменить бронь до её завершения можно в разделе «Мои брони».</p>
      </section>
    </div>
  )
}
