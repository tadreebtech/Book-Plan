/**
 * CatalogCard — one category tile on the catalog page.
 *
 * Layout (design 01.1): image on top, title + description, full-width CTA.
 * Colors come from the shared design tokens (see src/styles/tokens.css).
 */

import type { CatalogCategory } from '../../types'
import Button from '../ui/Button'
import './CatalogCard.css'

export interface CatalogCardProps {
  category: CatalogCategory
}

export default function CatalogCard({ category }: CatalogCardProps) {
  return (
    <article className="catalog-card">
      <img
        className="catalog-card__media"
        src={category.image}
        alt={category.imageAlt}
        loading="lazy"
      />

      <div className="catalog-card__body">
        <h2 className="catalog-card__title">{category.title}</h2>
        <p className="catalog-card__text">{category.description}</p>

        <Button
          className="catalog-card__action"
          aria-label={`Смотреть: ${category.title}`}
          href={`#catalog?category=${category.id}`}
        >
          Смотреть
        </Button>
      </div>
    </article>
  )
}
