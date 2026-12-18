import { PROVIDER_STEPS } from '../../data/providers'
import SectionHeader from '../ui/SectionHeader'
import Lines from '../ui/Lines'
import './ProvidersSection.css'

export default function ProvidersSection() {
  return (
    <section className="section section--white" id="providers">
      <div className="container">
        <SectionHeader
          eyebrow="Поставщикам"
          title={<Lines lines={['Предлагайте ресурсы.', 'Управляйте бронями.']} />}
          lead="В кабинете поставщика собраны ваши ресурсы, расписания и контакты клиентов."
        />

        <div className="providers">
          {PROVIDER_STEPS.map((item) => (
            <article className="provider" key={item.id}>
              <p className="num">{item.num}</p>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
