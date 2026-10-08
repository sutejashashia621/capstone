import { usePageTitle } from '../../lib/hooks'
import { CallToAction } from './home/CallToAction'
import { HeroSection } from './home/HeroSection'
import { HowItWorksSection } from './home/HowItWorksSection'
import { ImpactSection } from './home/ImpactSection'
import { MarqueeBand } from './home/MarqueeBand'
import { RecipientsSection } from './home/RecipientsSection'
import { TransparencySection } from './home/TransparencySection'
import { WhySection } from './home/WhySection'

export function HomePage() {
  usePageTitle('Rewoven — Give your unused clothes a second life')

  return (
    <>
      <HeroSection />
      <MarqueeBand />
      <HowItWorksSection />
      <WhySection />
      <ImpactSection />
      <RecipientsSection />
      <TransparencySection />
      <CallToAction />
    </>
  )
}
