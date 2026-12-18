/**
 * CatalogCard — one category tile on the catalog page.
 *
 * Layout (design 01.1): image on top, title + description, full-width CTA.
 * Colors come from the shared design tokens (see src/styles/tokens.css).
 */

import { useState } from 'react'
import type { CatalogCategory } from '../../types'
import Button from '../ui/Button'
import './CatalogCard.css'

export interface CatalogCardProps {
  category: CatalogCategory
}

export default function CatalogCard({ category }: CatalogCardProps) {
  const [showNote, setShowNote] = useState(false)

  const noteId = `catalog-note-${category.id}`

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

        {/* Category detail pages are not implemented yet — give clear feedback
            instead of a link to a non-existent anchor. */}
        <Button
          variant="primary"
          className="catalog-card__action"
          aria-label={`Смотреть: ${category.title}`}
          aria-describedby={noteId}
          onClick={() => setShowNote(true)}
        >
          Смотреть
        </Button>
        <p className="catalog-card__note" id={noteId} role="status">
          {showNote && 'Раздел в разработке'}
        </p>
      </div>
    </article>
  )
}
