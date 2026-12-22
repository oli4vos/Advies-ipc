/**
 * Public landing page. Composition only: every text comes from /config via
 * the platform layer, so switching LOPER_BRAND switches this whole page.
 */
import {
  AnswerContract,
  DemoBanner,
  ExpertAdmission,
  Faq,
  Hero,
  HowItWorks,
  PriceBands,
  SiteFooter,
  SiteHeader,
  TopicGrid,
  TrustList,
} from "./platform/components";

export default function LandingPage() {
  return (
    <>
      <DemoBanner />
      <SiteHeader />
      <main id="main-content" className="lp-main">
        <Hero />
        <TopicGrid />
        <HowItWorks id="hoe-het-werkt" />
        <AnswerContract />
        <PriceBands id="prijzen" />
        <TrustList />
        <Faq />
        <ExpertAdmission variant="teaser" />
      </main>
      <SiteFooter />
    </>
  );
}
