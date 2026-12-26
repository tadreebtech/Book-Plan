import { catalogCategory } from '../../data/catalog'
import { addressLabel, capacityLabel } from '../../features/client/listingLabels'
import { RESOURCE_KIND_LABELS } from '../../features/manager/resourceTypes'
import type { Listing } from '../../services/clientBookings'
import Button from '../ui/Button'
import PriceTag from './PriceTag'
import './CatalogCard.css'

interface ListingCardProps {
  item: Listing
  showKind: boolean
  onSelect: () => void
}

export default function ListingCard({ item, showKind, onSelect }: ListingCardProps) {
  return (
    <li className="catalog-card catalog-card--listing">
      <img
        className="catalog-card__media"
        src={catalogCategory(item.category)?.image}
        alt=""
        loading="lazy"
      />

      <div className="catalog-card__body">
        {showKind && <p className="eyebrow">{RESOURCE_KIND_LABELS[item.category]}</p>}
        <h3 className="catalog-card__title">{item.title}</h3>
        <p className="catalog-card__address">{addressLabel(item.address)}</p>
        <p className="catalog-card__text">{capacityLabel(item)}</p>
        <PriceTag price={item.price} />

        <Button
          variant="ghost"
          className="catalog-card__action"
          aria-label={`Подробнее: «${item.title}»`}
          onClick={(event) => {
            // Safari не фокусирует кнопку по щелчку, а диалог возвращает фокус открывшему его.
            event.currentTarget.focus()
            onSelect()
          }}
        >
          Подробнее
        </Button>
      </div>
    </li>
  )
}
