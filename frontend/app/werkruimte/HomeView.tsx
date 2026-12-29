import type { CaseItem } from "../lib/case-model";
import { Icon } from "./parts";

export function HomeView({
  onIntake,
  onAdvisor,
  onPolicy,
  onDashboard,
  open,
  cases,
}: {
  onIntake: () => void;
  onAdvisor: () => void;
  onPolicy: (policy: "privacy" | "terms" | "quality") => void;
  onDashboard: () => void;
  open: (id: string) => void;
  cases: CaseItem[];
}) {
  const businessCases = cases.filter(
    (item) => item.clientType !== "Particulier" || item.category === "Btw",
  );
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">BELASTINGHULP VOOR HET MKB</p>
          <h1>
            Een belastingvraag in uw bedrijf? <em>We maken duidelijk wat u moet doen.</em>
          </h1>
          <p className="lead">
            Deel uw verhaal, brief, document of een AI-antwoord dat u al heeft.
            U krijgt eerst een gratis eerste beoordeling. Is controle door een specialist
            nodig, dan ziet u vooraf de vaste prijs en wie verantwoordelijk is.
          </p>
          <div className="actions">
            <button className="button primary" onClick={onIntake}>
              Leg uw belastingvraag voor <Icon n="arrow" />
            </button>
            <button
              className="button secondary"
              onClick={() => document.getElementById("hoe-het-werkt")?.scrollIntoView({ behavior: "smooth" })}
            >
              Bekijk hoe het werkt
            </button>
          </div>
          <div className="hero-assurances" aria-label="Belangrijkste zekerheden">
            <span><Icon n="check" /> Eerste beoordeling gratis</span>
            <span><Icon n="check" /> Vooraf een vaste prijs</span>
            <span><Icon n="check" /> Specialist controleert</span>
          </div>
        </div>
        <aside className="hero-aside customer-route-card">
          <p className="eyebrow">U WEET VOORAF</p>
          <div className="customer-route">
            <div>
              <b>01</b>
              <span>Uw vraag is begrijpelijk gemaakt</span>
              <strong>Feiten, uiterste datum en ontbrekende informatie</strong>
            </div>
            <div className="is-current">
              <b>02</b>
              <span>U ziet de route en prijs</span>
              <strong>Gratis zelf verder of specialist vanaf €49*</strong>
            </div>
            <div>
              <b>03</b>
              <span>U krijgt een actiegericht antwoord</span>
              <strong>Bronnen, risico, uiterste datum en volgende stap</strong>
            </div>
          </div>
          <small>* Indicatieve demoprijs, exclusief btw. De echte prijs volgt pas na de eerste beoordeling.</small>
        </aside>
      </section>

      <section className="mkb-situations" aria-labelledby="situation-title">
        <div className="section-intro">
          <p className="eyebrow">WAARMEE KUNNEN WE HELPEN?</p>
          <h2 id="situation-title">Begin bij wat er speelt, niet bij de belastingwet.</h2>
          <p>U hoeft de juiste fiscale categorie niet te kennen. Kies herkenning of leg uw verhaal vrij voor.</p>
        </div>
        <div className="situation-grid">
          {[
            ["Btw & facturen", "Tarief, aftrek, vrijstelling of een factuur naar het buitenland."],
            ["Personeel & loon", "Loonheffingen, vergoedingen, auto van de zaak of een buitenlandse werknemer."],
            ["Kosten & aangifte", "Zakelijke kosten, aftrekposten of een onverwachte aanslag."],
            ["Brief of uiterste datum", "Een brief, controle, naheffing of bezwaar waarop u moet reageren."],
          ].map(([title, text], index) => (
            <button className="situation-card" key={title} onClick={onIntake}>
              <span>0{index + 1}</span>
              <strong>{title}</strong>
              <small>{text}</small>
              <Icon n="arrow" />
            </button>
          ))}
        </div>
      </section>

      <section className="process" id="hoe-het-werkt">
        <div>
          <p className="eyebrow">HOE HET WERKT</p>
          <h2>Van losse informatie naar een besluit waar u mee verder kunt.</h2>
        </div>
        <div className="process-grid">
          <Process
            n="01"
            title="Deel wat u heeft"
            text="Een rommelig verhaal, brief, document of eerder AI-antwoord is genoeg om te beginnen."
          />
          <Process
            n="02"
            title="Gratis eerste beoordeling"
            text="Wij ordenen de vraag, signaleren privacyrisico's en bepalen of gratis hulp volstaat."
          />
          <Process
            n="03"
            title="Vaste prijs en specialist"
            text="Als controle nodig is, ziet u de totale demoprijs en waarom de aanbevolen specialist past."
          />
          <Process
            n="04"
            title="Duidelijk antwoord en actie"
            text="U krijgt antwoord, onderbouwing, onzekerheden, de uiterste datum en concrete vervolgstappen."
          />
        </div>
      </section>

      <section className="service-ladder">
        <div className="section-intro">
          <p className="eyebrow">PASSENDE HULP, GEEN ZWAAR TRAJECT</p>
          <h2>Betaal alleen voor de controle die uw vraag nodig heeft.</h2>
        </div>
        <div className="service-grid">
          <article>
            <span className="service-number">01</span>
            <div className="service-copy">
              <p className="eyebrow">EERSTE BEOORDELING</p>
              <h3>Van losse informatie naar een heldere route.</h3>
              <p>Structuur, onderwerp, ontbrekende informatie en een duidelijke vervolgrichting.</p>
              <ul><li>Uw verhaal in eigen woorden</li><li>Privacycontrole</li><li>Doorverwijzing als een specialist niet nodig is</li></ul>
            </div>
            <div className="service-action">
              <strong>Gratis</strong>
              <button className="text-button" onClick={onIntake}>Start eerste beoordeling <Icon n="arrow" /></button>
            </div>
          </article>
          <article className="recommended-service">
            <span className="service-number">02</span>
            <div className="service-copy">
              <span className="service-badge">Voor een afgebakende vraag</span>
              <p className="eyebrow">BELASTINGCHECK</p>
              <h3>Zekerheid van een passende specialist.</h3>
              <p>Controle door een passende specialist, met bronnen en praktisch actieplan.</p>
              <ul><li>Vaste prijs vooraf</li><li>Eén gerichte verduidelijkingsronde</li><li>Gecontroleerd antwoord</li></ul>
            </div>
            <div className="service-action">
              <strong>Vanaf €49 <small>excl. btw*</small></strong>
              <span>Meest gekozen route</span>
            </div>
          </article>
          <article>
            <span className="service-number">03</span>
            <div className="service-copy">
              <p className="eyebrow">SPECIALISTISCH ADVIES</p>
              <h3>Meer risico vraagt een scherpere afbakening.</h3>
              <p>Voor meer feiten, hoger risico of een korte uiterste datum. U beslist pas na de prijs.</p>
              <ul><li>Specialist op onderwerp</li><li>Afbakening en verantwoordelijkheid vastgelegd</li><li>Meerwerk alleen na akkoord</li></ul>
            </div>
            <div className="service-action">
              <strong>Vaste prijs vooraf</strong>
              <span>Na de eerste inhoudelijke beoordeling</span>
            </div>
          </article>
        </div>
        <p className="price-note">* Dit zijn indicatieve prijzen in de proefversie. In de uiteindelijke versie staat altijd het totale bedrag exclusief btw vóór betaling in beeld.</p>
      </section>

      <section className="quality-proof">
        <div className="quality-copy">
          <p className="eyebrow">WIE DRAAGT DE VERANTWOORDELIJKHEID?</p>
          <h2>Techniek ordent. Een mens beoordeelt.</h2>
          <p>Fiscale Lijn is bemiddelaar en organiseert de vraaginvoer, de keuze van een passende specialist, betaling en kwaliteitscontrole. De gekozen specialist is verantwoordelijk voor het definitieve advies binnen de afgesproken afbakening.</p>
          <button className="text-button" onClick={() => onPolicy("quality")}>Lees hoe kwaliteit en klachten werken <Icon n="arrow" /></button>
        </div>
        <div className="quality-checks">
          <div><Icon n="shield" /><span><strong>Gecontroleerde specialist</strong><small>Identiteit, vakgebied, ervaring en verzekering worden vóór de uiteindelijke versie gecontroleerd.</small></span></div>
          <div><Icon n="file" /><span><strong>Bronnen en onzekerheid zichtbaar</strong><small>Geen bron betekent geen stellige conclusie. Ontbrekende feiten blijven in beeld.</small></span></div>
          <div><Icon n="lock" /><span><strong>Minimale gegevensdeling</strong><small>De specialist ziet alleen wat voor de beoordeling noodzakelijk is.</small></span></div>
        </div>
      </section>

      <section className="demo-cases">
        <div className="section-head">
          <div>
            <p className="eyebrow">VOORBEELDEN UIT DE DEMO</p>
            <h2>Zo ziet een zakelijke belastingvraag eruit.</h2>
          </div>
          <button className="text-button" onClick={onDashboard}>
            Mijn vragen bekijken <Icon n="arrow" />
          </button>
        </div>
        <div className="mini-list">
          {(businessCases.length ? businessCases : cases).slice(0, 3).map((c) => (
            <button key={c.id} className="mini-case" onClick={() => open(c.id)}>
              <span className="case-code">{c.id}</span>
              <strong>{c.title}</strong>
              <span>
                {c.category} · {c.complexity} · {c.fee ? `vaste demoprijs €${c.fee} excl. btw` : "eerste beoordeling"}
              </span>
              <Icon n="arrow" />
            </button>
          ))}
        </div>
      </section>
      <footer className="site-footer">
        <div className="footer-brand"><strong>fiscale lijn</strong><span>Belastinghulp voor het mkb</span></div>
        <div className="footer-links" aria-label="Informatie">
          <strong className="footer-heading">Informatie</strong>
          <button onClick={() => onPolicy("privacy")}>Privacy</button>
          <button onClick={() => onPolicy("terms")}>Platformrol & voorwaarden</button>
          <button onClick={() => onPolicy("quality")}>Kwaliteit & klachten</button>
        </div>
        <div className="footer-links secondary-links" aria-label="Alle pagina's">
          <strong className="footer-heading">Alle pagina&apos;s</strong>
          <button onClick={onAdvisor}>Voor adviseurs</button>
          <a href="../investeerders/">Voor investeerders</a>
          <a href="../partners/nob/">Voorstel voor de NOB</a>
          <a href="../partners/rb/">Voorstel voor het RB</a>
        </div>
        <span className="footer-disclaimer">Publieke demo · geen professioneel advies of beveiligde productieomgeving · 2026</span>
      </footer>
    </>
  );
}

export function Process({
  n,
  title,
  text,
}: {
  n: string;
  title: string;
  text: string;
}) {
  return (
    <div className="process-item">
      <b>{n}</b>
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  );
}
