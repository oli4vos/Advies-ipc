import Link from "next/link";
import { brand, paths } from "../site";
import { Text } from "../text";
import { RouteExplainer } from "./RouteExplainer";

export function Hero() {
  const { hero } = brand.copy;
  return (
    <section className="lp-hero lp-section" aria-labelledby="lp-hero-title">
      <div className="lp-hero-copy">
        <p className="lp-eyebrow"><Text value={hero.eyebrow} /></p>
        <h1 id="lp-hero-title">
          <Text value={hero.title} /> <em><Text value={hero.titleAccent} /></em>
        </h1>
        <p className="lp-lead"><Text value={hero.lead} /></p>
        <div className="lp-actions">
          <Link className="lp-button lp-button-primary" href={paths.ask}><Text value={hero.primaryCta} /></Link>
          <Link className="lp-button lp-button-secondary" href={paths.howItWorks}><Text value={hero.secondaryCta} /></Link>
        </div>
        <ul className="lp-checks">
          {hero.bullets.map((bullet) => (
            <li key={bullet}><Text value={bullet} /></li>
          ))}
        </ul>
      </div>
      <aside className="lp-hero-aside">
        <RouteExplainer />
      </aside>
    </section>
  );
}
