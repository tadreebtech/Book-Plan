import { CATEGORIES, FEATURED_CATEGORY } from '../../data/categories'
import Lines from '../ui/Lines'
import SectionHeader from '../ui/SectionHeader'
import './CategoriesSection.css'

export default function CategoriesSection() {
  return (
    <section className="section section--white" id="categories">
      <div className="container">
        <SectionHeader
          eyebrow="Категории"
          title={<Lines lines={['Аудитории, столики', 'и номера']} />}
          lead="Выберите место для занятия, ужина или поездки."
        />

        <div className="categories">
          <a className="category-main" href="#catalog?category=UNIVERSITY_ROOM">
            <p className="label">{FEATURED_CATEGORY.label}</p>
            <h3>
              <Lines lines={FEATURED_CATEGORY.title} />
            </h3>
            <p>
              <Lines lines={FEATURED_CATEGORY.text} />
            </p>
          </a>

          <div className="categories__side">
            {CATEGORIES.map((category) => (
              <a className="category" key={category.id} href={'#catalog?category=' + category.id}>
                <p className="label">{category.label}</p>
                <h3>{category.title}</h3>
                <p>{category.text}</p>
              </a>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
