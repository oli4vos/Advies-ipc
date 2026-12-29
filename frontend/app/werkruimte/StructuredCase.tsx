import { useState } from "react";
import { findSensitiveData } from "../lib/anonymisation";
import type { CaseItem } from "../lib/case-model";
import { Icon } from "./parts";

export function StructuredCase({
  item,
  confirm,
  edit,
}: {
  item: CaseItem;
  confirm: (anonymizedText: string) => void;
  edit: () => void;
}) {
  const [anonymisationApproved, setAnonymisationApproved] = useState(false);
  const [anonymizedText, setAnonymizedText] = useState(
    item.anonymizedDescription || item.summary || "",
  );
  const originalText =
    item.originalDescription ||
    "Uw oorspronkelijke vrije tekst blijft alleen zichtbaar in uw klantomgeving.";
  const findings = findSensitiveData(anonymizedText);
  const previewParts: Array<React.ReactNode> = [];
  let previewCursor = 0;
  findings.forEach((finding, index) => {
    if (finding.index < previewCursor) return;
    previewParts.push(anonymizedText.slice(previewCursor, finding.index));
    previewParts.push(
      <mark className="sensitive-mark" key={`${finding.label}-${index}`}>
        {finding.value}
      </mark>,
    );
    previewCursor = finding.index + finding.value.length;
  });
  previewParts.push(anonymizedText.slice(previewCursor));
  return (
    <section className="page narrow">
      <div className="page-head">
        <div>
          <p className="eyebrow">KLANT / STRUCTUURCONTROLE</p>
          <h1>Uw verhaal, teruggebracht tot de kern.</h1>
          <p>
            Controleer eerst wat wij uit uw vrije tekst hebben gehaald. U hoeft
            geen fiscale samenvatting te schrijven; geef alleen aan of de feiten
            herkenbaar zijn.
          </p>
        </div>
      </div>
      <div className="structure-banner">
        <Icon n="check" />
        <div>
          <strong>Voorlopige structuur gemaakt</strong>
          <span>
            De volgende stap is nog geen publicatie. We wachten op uw
            bevestiging.
          </span>
        </div>
      </div>
      <section className="anonymisation-review">
        <div className="block-title">
          <span>PRIVACYCONTROLE</span>
          <h2>Controleer de anonimisering</h2>
          <small>verplicht vóór beoordeling</small>
        </div>
        <p>
          Controleer of de tekst hieronder geen namen, adressen, contactgegevens,
          bedrijfsnamen of andere herkenbare informatie meer bevat. Ontbreekt er
          iets of staat er nog een herkenbaar detail in? Kies dan voor aanpassen.
        </p>
        <div className="anonymisation-columns">
          <div>
            <span className="card-label">ALLEEN VOOR U</span>
            <p>{originalText}</p>
          </div>
          <div className="anonymised-preview">
            <span className="card-label">NAAR ADVISEURS</span>
            <div className="privacy-preview-text">{previewParts}</div>
            <label className="privacy-edit-label">
              Geanonimiseerde tekst aanpassen
              <textarea
                rows={6}
                value={anonymizedText}
                onChange={(event) => {
                  setAnonymizedText(event.target.value);
                  setAnonymisationApproved(false);
                }}
              />
            </label>
            {findings.length > 0 ? (
              <div className="privacy-warning">
                <b>{findings.length} mogelijk herkenbare gegevens gevonden</b>
                <span>{findings.map((finding) => finding.label).join(" · ")}</span>
              </div>
            ) : (
              <div className="privacy-safe">Geen herkenbare patronen gevonden.</div>
            )}
          </div>
        </div>
        <label className="approval-row">
          <input
            type="checkbox"
            checked={anonymisationApproved}
            onChange={(event) => setAnonymisationApproved(event.target.checked)}
          />
          <span>
            Ik heb de geanonimiseerde tekst gecontroleerd en ga ermee akkoord dat
            deze versie aan adviseurs wordt getoond.
          </span>
        </label>
        <div className="privacy-review-actions">
          <button type="button" className="text-button" onClick={edit}>
            Dit klopt niet — terug naar aanpassen
          </button>
          <span>{findings.length > 0 ? "Verwijder eerst de gemarkeerde gegevens." : "De tekst kan ter beoordeling worden aangeboden."}</span>
        </div>
      </section>
      <div className="structure-grid">
        <section className="structure-card">
          <div className="card-label">VOORGESTELDE KERNVRAAG</div>
          <h2>{item.customerQuestion}</h2>
          <small>Afgeleid uit de omschrijving en uw aanvullende vraag</small>
        </section>
        <section className="structure-card">
          <div className="card-label">VASTGESTELDE FEITEN</div>
          {item.facts.map((fact, i) => (
            <div className="fact-line" key={fact}>
              <span className="fact-check"><Icon n="check" /></span>
              <span>{fact}</span>
              <small>uit klanttekst</small>
            </div>
          ))}
        </section>
        <section className="structure-card issue-card">
          <div className="card-label">NOG TE CONTROLEREN</div>
          <div className="issue">
            <b>{item.missing} ontbrekende feiten</b>
            <span>
              Een adviseur heeft extra informatie nodig om de conclusie te
              onderbouwen.
            </span>
          </div>
          <div className="issue">
            <b>Privacycontrole</b>
            <span>
              Herkenbare persoonsgegevens worden vóór publicatie vervangen door
              placeholders.
            </span>
          </div>
          <div className="issue">
            <b>Broncontrole</b>
            <span>
              De AI-analyse is een concept. Geen bron betekent geen stellige
              conclusie.
            </span>
          </div>
        </section>
        <section className="structure-card">
          <div className="card-label">VOORGESTELDE SPECIALIST</div>
          <div className="match-preview">
            <strong>{item.category}</strong>
            <span>{item.tags.join(" · ")}</span>
            <b>
              {item.complexity} · {item.minutes}
            </b>
          </div>
          {item.externalAi && (
            <div className="external-mini">
              <b>Extern AI-antwoord apart gehouden</b>
              <span>
                De adviseur ziet dit als informatie van de klant, niet als conclusie van het platform.
              </span>
            </div>
          )}
        </section>
      </div>
      <div className="structure-actions">
        <button className="button secondary" onClick={edit}>
          Structuur aanpassen
        </button>
        <button
          className="button primary"
          disabled={!anonymisationApproved || findings.length > 0}
          onClick={() => confirm(anonymizedText)}
        >
          Klopt, laat beoordelen <Icon n="arrow" />
        </button>
      </div>
    </section>
  );
}
