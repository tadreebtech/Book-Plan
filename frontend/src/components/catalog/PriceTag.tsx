import { priceLabel } from '../../features/client/listingLabels'
import type { Listing } from '../../services/clientBookings'
import './PriceTag.css'

export default function PriceTag({ price }: { price: Listing['price'] }) {
  return (
    <p className={price === null ? 'price-tag price-tag--unknown' : 'price-tag'}>
      {priceLabel(price)}
    </p>
  )
}
