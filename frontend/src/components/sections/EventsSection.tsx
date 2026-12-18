import { EVENT_PLAN } from '../../data/eventPlan'
import Lines from '../ui/Lines'
import './EventsSection.css'

export default function EventsSection() {
  return (
    <section className="section section--page" id="events">
      <div className="container">
        <div className="event">
          <div>
            <p className="eyebrow">{EVENT_PLAN.eyebrow}</p>
            <h2>
              <Lines lines={EVENT_PLAN.title} />
            </h2>
            <p>{EVENT_PLAN.text}</p>
          </div>

          <div className="plan">
            <p className="label">{EVENT_PLAN.planLabel}</p>
            <h3>{EVENT_PLAN.planTitle}</h3>
            <ul className="chips">
              {EVENT_PLAN.planItems.map((item) => (
                <li className="chip" key={item}>
                  {item}
                </li>
              ))}
            </ul>
            <p>{EVENT_PLAN.planNote}</p>
          </div>
        </div>
      </div>
    </section>
  )
}
