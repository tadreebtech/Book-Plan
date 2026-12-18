import { BOOKING_STEPS } from '../../data/steps'
import SectionHeader from '../ui/SectionHeader'
import Lines from '../ui/Lines'
import './HowItWorksSection.css'

export default function HowItWorksSection() {
  return (
    <section className="section section--page" id="how">
      <div className="container">
        <SectionHeader
          eyebrow="Как забронировать"
          title={<Lines lines={['От поиска —', 'к подтверждению']} />}
          lead="Войдите в аккаунт, чтобы найти ресурс и забронировать его."
        />

        <ol className="steps">
          {BOOKING_STEPS.map((step) => (
            <li className="step" key={step.id}>
              <p className="label">{step.label}</p>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
