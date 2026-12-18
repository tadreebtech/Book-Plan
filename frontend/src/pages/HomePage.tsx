import BookingsSection from '../components/sections/BookingsSection'
import CategoriesSection from '../components/sections/CategoriesSection'
import CtaSection from '../components/sections/CtaSection'
import EventsSection from '../components/sections/EventsSection'
import FAQSection from '../components/sections/FAQSection'
import HeroSection from '../components/sections/HeroSection'
import HowItWorksSection from '../components/sections/HowItWorksSection'
import ProvidersSection from '../components/sections/ProvidersSection'
import type { SessionUser } from '../services/session'

export default function HomePage({ user }: { user: SessionUser | null }) {
  return (
    <>
      <HeroSection user={user} />
      <CategoriesSection />
      <HowItWorksSection />
      <BookingsSection signedIn={!!user} />
      <EventsSection />
      <ProvidersSection />
      <CtaSection signedIn={!!user} />
      <FAQSection />
    </>
  )
}
