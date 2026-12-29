"use client";
import "../ux-extra.css";
import { useState } from "react";
import { Icon } from "../werkruimte/parts";

type PitchScenario = "conservative" | "base" | "growth";

const pitchYears = [
  {
    year: "Jaar 1",
    monthlyCases: 180,
    aov: 105,
    opex: 105000,
    focus: "Proef en bewijs van herhaalgebruik",
  },
  {
    year: "Jaar 2",
    monthlyCases: 750,
    aov: 112,
    opex: 240000,
    focus: "Bewijzen dat het aanbod past bij de vraag in loonheffingen en btw",
  },
  {
    year: "Jaar 3",
    monthlyCases: 2400,
    aov: 122,
    opex: 480000,
    focus: "Opschalen naar meerdere fiscale disciplines",
  },
  {
    year: "Jaar 4",
    monthlyCases: 5800,
    aov: 134,
    opex: 950000,
    focus: "Landelijke dekking en werkgeverskanalen",
  },
  {
    year: "Jaar 5",
    monthlyCases: 11000,
    aov: 145,
    opex: 1650000,
    focus: "Marktleider voor de eerste analyse van belastingvragen",
  },
];

const pitchScenarios: Record<
  PitchScenario,
  { label: string; volume: number; cost: number; note: string }
> = {
  conservative: {
    label: "Conservatief",
    volume: 0.55,
    cost: 0.85,
    note: "Langzamere klantenwerving en beperkte uitbreiding buiten de eerste onderwerpen.",
  },
  base: {
    label: "Basisscenario",
    volume: 1,
    cost: 1,
    note: "Gecontroleerde groei via herhaalgebruik, adviseurs en werkgeverskanalen.",
  },
  growth: {
    label: "Groeiscenario",
    volume: 1.55,
    cost: 1.25,
    note: "Sneller bereik door samenwerkingen en voldoende beschikbare specialisten.",
  },
};

export function BusinessCase({ standalone = false }: { standalone?: boolean } = {}) {
  const [scenario, setScenario] = useState<PitchScenario>("base");
  const assumptions = pitchScenarios[scenario];
  const rows = pitchYears.map((item) => {
    const monthlyCases = Math.round(item.monthlyCases * assumptions.volume),
      gmv = monthlyCases * item.aov * 12,
      arr = gmv * 0.18,
      opex = Math.round(item.opex * assumptions.cost);
    return { ...item, monthlyCases, gmv, arr, opex, runRateMargin: arr - opex };
  });
  const money = (value: number) =>
    new Intl.NumberFormat("nl-NL", {
      style: "currency",
      currency: "EUR",
      notation: value >= 100000 ? "compact" : "standard",
      maximumFractionDigits: value >= 100000 ? 1 : 0,
    }).format(value);
  const yearThree = rows[2],
    yearFive = rows[4],
    maxArr = Math.max(...rows.map((row) => row.arr));
  return (
    <section className="investor-page">
      <nav className="pitch-nav" aria-label="Investeerderspagina">
        <a className="pitch-brand" href={standalone ? "../" : "./"}>
          <span className="brand-mark">F</span>
          <span>
            <b>fiscale lijn</b>
            <small>voor investeerders</small>
          </span>
        </a>
        <div className="pitch-nav-links">
          <a href="#model">Model</a>
          <a href="#markttoegang">Markttoegang</a>
          <a href="#economie">Economie</a>
          <a href="#bewijsplan">Bewijsplan</a>
        </div>
        <a className="pitch-product-link" href={standalone ? "../" : "./"}>
          Bekijk product <Icon n="arrow" />
        </a>
      </nav>
      <div className="pitch-hero">
        <div className="pitch-copy">
          <p className="eyebrow">INVESTEERDERSVOORSTEL / VOORLOPIGE AANNAMES</p>
          <h1>
            Belastinghulp voor het mkb,
            <br />
            <em>zonder zwaar adviestraject.</em>
          </h1>
          <p className="pitch-thesis">
            Fiscale Lijn begint bij concrete belastingvragen van kleine en
            middelgrote ondernemingen. Het platform maakt losse informatie
            beoordeelbaar; AI ondersteunt de eerste analyse en een passende
            specialist blijft verantwoordelijk voor het eindantwoord.
          </p>
          <div className="pitch-value-statement">
            <span>KERNBELOFTE</span>
            <strong>
              Sneller betaalbare belastingzekerheid voor ondernemers. Genoeg
              passend werk voor fiscalisten om specialist te worden én te blijven.
            </strong>
            <p>
              Fiscale Lijn bundelt versnipperde vragen per vakgebied en brengt
              iedere afgebakende casus naar de fiscalist met de juiste diepgang.
            </p>
          </div>
          <div className="pitch-tags">
            <span>Vraag en aanbod bij elkaar</span>
            <span>Altijd menselijke eindcontrole</span>
            <span>Eerste focus: btw en werkgeversvragen</span>
          </div>
        </div>
        <aside className="investment-ask">
          <span className="ask-label">INDICATIEVE EERSTE INVESTERINGSRONDE</span>
          <strong>€250.000</strong>
          <p>
            18 maanden om het aanbod, terugkerende klanten en de opbrengst per
            opdracht in twee soorten MKB-vragen te bewijzen.
          </p>
          <div className="funding-split">
            <span>
              <b>45%</b> product & veiligheid
            </span>
            <span>
              <b>30%</b> klanten bereiken
            </span>
            <span>
              <b>15%</b> wet- en regelgeving
            </span>
            <span>
              <b>10%</b> operatie
            </span>
          </div>
        </aside>
      </div>

      <div className="problem-model" id="model">
        <div className="pitch-problem">
          <p className="eyebrow">HET PROBLEEM</p>
          <h2>
            Klanten verwachten snelheid. Fiscalisten moeten specialiseren. De
            markt brengt die twee nog niet efficiënt samen.
          </h2>
          <p>
            Een fiscalist kan niet op ieder onderwerp actuele diepgang blijven
            bieden. Tegelijk krijgt een individuele praktijk vaak te weinig
            gelijksoortige casussen om een specialisme versneld op te bouwen en
            scherp te houden. Ondernemers betalen ondertussen voor voorbereiding en
            zoektijd, terwijl zij vooral snel zekerheid over één concrete vraag
            nodig hebben.
          </p>
        </div>
        <div className="model-steps">
          <div>
            <b>01</b>
            <span>
              De ondernemer deelt vrije tekst, documenten en eventueel een bestaand
              AI-antwoord.
            </span>
          </div>
          <div>
            <b>02</b>
            <span>
              Het platform structureert, anonimiseert en maakt risico en
              ontbrekende feiten zichtbaar.
            </span>
          </div>
          <div>
            <b>03</b>
            <span>
              Het platform adviseert één passende specialist en toont afbakening,
              vaste prijs en onderbouwing; alternatieven blijven mogelijk.
            </span>
          </div>
          <div>
            <b>04</b>
            <span>
              Na betaling controleert de adviseur het concept en levert een
              onderbouwd antwoord.
            </span>
          </div>
        </div>
      </div>

      <section className="market-entry" id="markttoegang">
        <div className="market-entry-copy">
          <p className="eyebrow">WAAROM NU / EERSTE DOELGROEP</p>
          <h2>Begin smal waar de vraag herhaalbaar en de waarde direct zichtbaar is.</h2>
          <p>
            Het uitgangspunt is niet dat AI de fiscalist vervangt. AI verlaagt de
            voorbereidingslast, terwijl een gekwalificeerde specialist het
            oordeel geeft. De eerste focus ligt daarom op afgebakende btw- en
            werkgeversvragen van mkb-ondernemers: vaak genoeg om patronen
            te leren, specifiek genoeg om de keuze voor een specialist uit te leggen en gebundeld
            genoeg om duurzame specialistische praktijken te voeden.
          </p>
        </div>
        <div className="market-entry-path" aria-label="Marktbenadering in drie fasen">
          <article>
            <span>01 / VRAAG</span>
            <strong>MKB met een concrete belastingbeslissing</strong>
            <p>Start bij btw, bedrijfskosten en loonheffingen; geen brede adviestrajecten.</p>
          </article>
          <article>
            <span>02 / KLANTEN BEREIKEN</span>
            <strong>Boekhouders en salarisadministrateurs als vertrouwenskanaal</strong>
            <p>Zij signaleren de vraag, maar hebben niet altijd de specialistische capaciteit.</p>
          </article>
          <article>
            <span>03 / AANBOD</span>
            <strong>Gecontroleerde NOB- en RB-specialisten</strong>
            <p>Gerichte opdrachten, minder klantenwerving en een hogere waarde per gewerkt uur.</p>
          </article>
        </div>
      </section>

      <section className="economics-section" id="economie">
        <div className="section-head">
          <div>
            <p className="eyebrow">OPBRENGST PER OPDRACHT / BASISSCENARIO</p>
            <h2>
              Omzet groeit met betaalde opdrachten, niet met een groot
              ondersteuningsteam.
            </h2>
          </div>
          <p className="section-note">
            Eerste verdienmodel: 18% platformvergoeding op de opdrachtwaarde.
            Zakelijke abonnementen en licenties zijn niet in de raming opgenomen.
          </p>
        </div>
        <div className="metric-ribbon">
          <div>
            <small>Gem. opdrachtwaarde jaar 3</small>
            <strong>{money(yearThree.aov)}</strong>
            <span>incl. adviseursvergoeding</span>
          </div>
          <div>
            <small>Aandeel voor het platform</small>
            <strong>18%</strong>
            <span>op basis van betaalde opdrachten</span>
          </div>
          <div>
            <small>Variabele platformkosten</small>
            <strong>± €4</strong>
            <span>betaling, AI en opslag per casus</span>
          </div>
          <div>
            <small>Bijdrage per casus jaar 3</small>
            <strong>{money(yearThree.aov * 0.18 - 4)}</strong>
            <span>vóór vaste kosten</span>
          </div>
        </div>
      </section>

      <section className="forecast-section">
        <div className="forecast-head">
          <div>
            <p className="eyebrow">VIJFJARENPLAN</p>
            <h2>Een toetsbaar pad naar {money(yearFive.arr)} jaarlijkse platformomzet.</h2>
            <p>{assumptions.note}</p>
          </div>
          <div
            className="scenario-control"
            aria-label="Kies financieel scenario"
          >
            {(Object.keys(pitchScenarios) as PitchScenario[]).map((key) => (
              <button
                key={key}
                className={scenario === key ? "active" : ""}
                onClick={() => setScenario(key)}
              >
                {pitchScenarios[key].label}
              </button>
            ))}
          </div>
        </div>
        <div className="forecast-table-wrap">
          <table className="forecast-table">
            <thead>
              <tr>
                <th>Periode</th>
                <th>Casussen / maand</th>
                <th>Gem. opdracht</th>
                <th>Totale opdrachtwaarde per jaar</th>
                <th>Platformomzet per jaar</th>
                <th>Jaarlijkse bedrijfskosten</th>
                <th>Ruimte op jaarbasis</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.year}>
                  <td>
                    <strong>{row.year}</strong>
                    <small>{row.focus}</small>
                  </td>
                  <td>
                    {new Intl.NumberFormat("nl-NL").format(row.monthlyCases)}
                  </td>
                  <td>{money(row.aov)}</td>
                  <td>{money(row.gmv)}</td>
                  <td className="arr-cell">
                    <b>{money(row.arr)}</b>
                    <span>
                      <i
                        style={{
                          width: `${Math.max(4, (row.arr / maxArr) * 100)}%`,
                        }}
                      />
                    </span>
                  </td>
                  <td>{money(row.opex)}</td>
                  <td
                    className={row.runRateMargin >= 0 ? "positive" : "negative"}
                  >
                    {row.runRateMargin >= 0 ? "+" : ""}
                    {money(row.runRateMargin)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="forecast-footnote">
          De platformomzet per jaar is berekend met het maandvolume aan het
          einde van ieder jaar: maandelijkse casussen × gemiddelde
          opdrachtwaarde × 18% × 12. De ruimte op jaarbasis is het verschil
          tussen die omzet en de geraamde bedrijfskosten; dit is geen
          boekhoudkundige jaarwinst. Bedragen zijn exclusief btw en
          financieringskosten.
        </p>
      </section>

      <section className="evidence-section" aria-labelledby="evidence-title">
        <div>
          <p className="eyebrow">FASE VAN HET BEDRIJF</p>
          <h2 id="evidence-title">Werkend productconcept; commerciële aannames nog te bewijzen.</h2>
        </div>
        <dl className="evidence-ledger">
          <div>
            <dt>Gebouwd</dt>
            <dd>Werkende proef van vraaginvoer, anonimisering, keuze van een specialist, betaling en menselijke beoordeling.</dd>
          </div>
          <div>
            <dt>Nog te toetsen</dt>
            <dd>Betalingsbereidheid, herhaalgebruik, doorlooptijd en voldoende actieve specialisten.</dd>
          </div>
          <div>
            <dt>Voorwaarde voor verdere investering</dt>
            <dd>Pas uitbreiden wanneer klanttevredenheid én opbrengst per casus steeds opnieuw haalbaar blijken.</dd>
          </div>
        </dl>
      </section>

      <div className="milestone-grid" id="bewijsplan">
        <section>
          <p className="eyebrow">UITVOERINGSPLAN</p>
          <h2>Eerst bewijzen, dan uitbreiden.</h2>
          <div className="milestones">
            <div>
              <b>0—12 maanden</b>
              <strong>Bewijzen dat klanten betalen</strong>
              <span>
                50 actieve adviseurs, 180 casussen per maand en aantoonbaar
                herhaalgebruik.
              </span>
            </div>
            <div>
              <b>12—24 maanden</b>
              <strong>Bewijzen hoe klanten ons vinden</strong>
              <span>
                Boekhouders-, werkgevers- en softwarekanalen openen; 750 casussen per
                maand.
              </span>
            </div>
            <div>
              <b>24—36 maanden</b>
              <strong>Categorie uitbreiden</strong>
              <span>
                Van btw en werkgeversvragen naar winst, bv en internationaal
                ondernemen; particuliere onderwerpen volgen pas later.
              </span>
            </div>
          </div>
        </section>
        <section className="defensibility">
          <p className="eyebrow">BLIJVEND VOORDEEL</p>
          <h2>De voorsprong zit in gegevens uit het werkproces, niet in één AI-model.</h2>
          <ul>
            <li>
              <b>Geordende gegevens uit belastingvragen</b>
              <span>
                Feiten, ontbrekende informatie, bronnen en uitkomsten worden
                herbruikbaar.
              </span>
            </li>
            <li>
              <b>Vertrouwd adviseursnetwerk</b>
              <span>
                Gecontroleerde specialisaties, reactietijd en beoordelingen
                verbeteren de keuze van een passende specialist.
              </span>
            </li>
            <li>
              <b>Het werkproces leert mee</b>
              <span>
                Elke menselijke beoordeling scherpt de vraaginvoer, prijsinschatting en
                kwaliteitscontroles aan.
              </span>
            </li>
          </ul>
        </section>
      </div>

      <section className="risk-section">
        <div>
          <p className="eyebrow">BELANGRIJKSTE RISICO'S</p>
          <h2>Investeer op meetpunten, niet op optimisme.</h2>
        </div>
        <div className="risk-list">
          <article>
            <b>Juridische positionering</b>
            <p>
              Platformvoorwaarden, beroepsaansprakelijkheid en facturatie namens
              adviseurs vóór een betaalde proef juridisch laten controleren.
            </p>
          </article>
          <article>
            <b>Voldoende vraag en beschikbare specialisten</b>
            <p>
              Start met twee onderwerpen, maximaal drie besloten aanbiedingen en
              vaste reactietijden.
            </p>
          </article>
          <article>
            <b>Vertrouwen en privacy</b>
            <p>
              Een centrale server in Python, opslag in de EU, minimale gegevensverwerking en menselijke
              eindcontrole als vaste eisen.
            </p>
          </article>
          <article>
            <b>Kosten om klanten te bereiken</b>
            <p>
              Eerst bestaande netwerken van adviseurs en partners bewijzen; betaalde
              groei pas na positieve bijdrage per casus.
            </p>
          </article>
        </div>
      </section>

      <div className="assumption-banner">
        <Icon n="file" />
        <div>
          <b>Dit is een rekenmodel voor deze presentatie, geen voorspelling.</b>
          <span>
            Alle bedragen, aantallen en mijlpalen zijn voorlopige aannames van het team voor
            discussie en moeten met proeven, gesprekken en echte cijfers over
            gebruik en betaling worden getoetst.
          </span>
        </div>
      </div>
      <section className="pitch-close">
        <p className="eyebrow">WAAROM DIT EEN INVESTERING VERDIENT</p>
        <h2>De toekomst is geen generalist voor iedere vraag, maar de juiste specialist op het juiste moment.</h2>
        <p className="pitch-close-thesis">
          Fiscale Lijn maakt die toekomst schaalbaar: snelle en betaalbare
          zekerheid voor klanten, een voorspelbaarder volume passend werk voor
          fiscalisten en een kwaliteitsnetwerk dat met iedere menselijke beoordeling
          beter wordt.
        </p>
        <div>
          <span>Indicatieve ronde</span>
          <strong>€250.000 eerste investering</strong>
          <small>Onder voorbehoud van toetsing in een proef, juridische inrichting en definitieve begroting.</small>
        </div>
        <a className="button primary" href={standalone ? "../" : "./"}>
          Bekijk het werkende product <Icon n="arrow" />
        </a>
      </section>
      <footer>
        <span>fiscale lijn</span>
        <span>Investeerdersvoorstel · werkversie · september 2026</span>
      </footer>
    </section>
  );
}
