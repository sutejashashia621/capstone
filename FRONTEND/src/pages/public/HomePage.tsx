import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { usePageTitle } from '../../lib/hooks'
import { CallToAction } from './home/CallToAction'
import { HeroSection } from './home/HeroSection'
import { HowItWorksSection } from './home/HowItWorksSection'
import { ImpactSection } from './home/ImpactSection'
import { RecipientsSection } from './home/RecipientsSection'
import { TransparencySection } from './home/TransparencySection'
import { WhySection } from './home/WhySection'

export function HomePage() {
  usePageTitle('ClothRelay — Give your unused clothes a second life')
  const { hash } = useLocation()

  useEffect(() => {
    if (!hash) return
    const target = document.querySelector(hash)
    if (target) {
      const timer = window.setTimeout(
        () => target.scrollIntoView({ behavior: 'smooth', block: 'start' }),
        60,
      )
      return () => window.clearTimeout(timer)
    }
  }, [hash])

  return (
    <>
      <HeroSection />
      <HowItWorksSection />
      <WhySection />
      <ImpactSection />
      <RecipientsSection />
      <TransparencySection />
      <CallToAction />
    </>
  )
}
