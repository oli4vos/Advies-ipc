import { useState } from "react";
import type { ReviewInput } from "../lib/api";
import type { CaseItem } from "../lib/case-model";
import { ExampleButton, Icon } from "./parts";

export function Review({
  item,
  back,
  submit,
}: {
  item: CaseItem;
  back: () => void;
  submit: (input: ReviewInput) => void;
}) {
  const [notes, setNotes] = useState("");
  const [finalAnswer, setFinalAnswer] = useState(
    `Kort antwoord\n\nWat dit voor uw onderneming betekent\n\nWat u nu moet doen\n\nUiterste datum\n\nOnzekerheden en ontbrekende informatie\n\nBronnen\n\nWanneer extra hulp nodig is`,
  );
  const [checks, setChecks] = useState([true, false, false, false]);
  const [verdict, setVerdict] = useState("");
  const toggle = (i: number) =>
    setChecks((current) =>
      current.map((value, index) => (index === i ? !value : value)),
    );
  const canSubmit = checks.every(Boolean) && Boolean(verdict) && finalAnswer.trim().length >= 80 && notes.trim().length >= 20;
  const fillExample = () => {
    setFinalAnswer(
      `Kort antwoord\nDe conclusie uit het AI-concept is alleen bruikbaar nadat de onderliggende documenten zijn gecontroleerd.\n\nWat dit voor uw onderneming betekent\nEr kan een correctie of aangepaste verwerking nodig zijn; de precieze uitkomst hangt af van de bevestigde feiten.\n\nWat u nu moet doen\n1. Controleer de genoemde documenten.\n2. Leg de ontbrekende gegevens vast.\n3. Pas daarna de aangifte of administratie aan.\n\nUiterste datum\nHandel vóór de eerstvolgende aangifte- of reactiedatum.\n\nOnzekerheden en ontbrekende informatie\nDe relevante documenten zijn nog niet inhoudelijk gecontroleerd.\n\nBronnen\n${item.source}.\n\nWanneer extra hulp nodig is\nLaat aanvullend beoordelen wanneer de documenten afwijken of de Belastingdienst al een standpunt heeft ingenomen.`,
    );
    setNotes(
      "De AI-conclusie is inhoudelijk bruikbaar, maar de loonstroken en jaaropgaven moeten worden gecontroleerd. De onzekerheid en vervolgstap zijn daarom expliciet aan de klant uitgelegd.",
    );
    setVerdict("PARTIALLY_CORRECT");
    setChecks([true, true, true, true]);
  };
  return (
    <section className="page">
      <div className="page-head">
        <div>
          <p className="eyebrow">ADVISEUR / INHOUDELIJKE BEOORDELING</p>
          <h1>Maak het antwoord betrouwbaar.</h1>
          <p>
            Vergelijk de eerste analyse met de informatie van de klant en leg vast wat u heeft
            gecontroleerd.
          </p>
        </div>
        <button className="text-button" onClick={back}>
          ← Terug naar casus
        </button>
      </div>
      <div className="review-grid">
        <div>
          <div className="example-callout review-example-callout">
            <div>
              <strong>Voorbeeldbeoordeling laden</strong>
              <span>Vult een controleerbaar antwoord, toelichting en controlepunten in.</span>
            </div>
            <ExampleButton onClick={fillExample} />
          </div>
          <div className="review-pane">
            <div className="pane-head">
              <span>EERSTE ANALYSE DOOR HET PLATFORM</span>
              <em>AI-CONCEPT</em>
            </div>
            <p>{item.aiAnswer}</p>
            <div className="review-choice" role="group" aria-label="Oordeel over het AI-concept">
              {[
                ["CORRECT", "Correct"],
                ["PARTIALLY_CORRECT", "Gedeeltelijk correct"],
                ["INCORRECT", "Onjuist"],
                ["INSUFFICIENT_SUPPORT", "Onvoldoende onderbouwd"],
                ["MISSING_INFORMATION", "Ontbrekende informatie"],
              ].map(([value, label]) => (
                <button
                  type="button"
                  className={verdict === value ? "active" : ""}
                  aria-pressed={verdict === value}
                  onClick={() => setVerdict(value)}
                  key={value}
                >
                  {verdict === value && <Icon n="check" />}{label}
                </button>
              ))}
            </div>
          </div>
          {item.externalAi && (
            <div className="review-pane external-pane">
              <div className="pane-head">
                <span>INFORMATIE VAN DE KLANT</span>
                <em>AI-ANTWOORD UIT ANDERE BRON</em>
              </div>
              <p>{item.anonymizedExternalAi || item.externalAi}</p>
              <small>
                Controleer vooral aannames, bronverwijzingen en ontbrekende
                feiten.
              </small>
            </div>
          )}
          <label className="final-answer">
            <span className="field-heading">
              <span>Definitief gecontroleerd antwoord</span>
              <ExampleButton onClick={fillExample} label="Voorbeeld" />
            </span>
            <textarea
              rows={9}
              value={finalAnswer}
              onChange={(event) => setFinalAnswer(event.target.value)}
            />
          </label>
        </div>
        <aside className="review-side">
          <div className="summary-panel">
            <p className="eyebrow">CONTROLEPUNTEN</p>
            {[
              "Feitenrelaas gecontroleerd",
              "Bron en versie gecontroleerd",
              "Ontbrekende informatie benoemd",
              "Onzekerheid duidelijk gemaakt",
            ].map((x, i) => (
              <label className="check-row" key={x}>
                <input
                  type="checkbox"
                  checked={checks[i]}
                  onChange={() => toggle(i)}
                />
                {x}
              </label>
            ))}
            <label>
              <span className="field-heading">
                <span>Toelichting voor klant</span>
                <ExampleButton onClick={() => setNotes("De belangrijkste feiten en bronnen zijn gecontroleerd. Waar informatie ontbreekt, is dat expliciet benoemd.")} label="Voorbeeld" />
              </span>
              <textarea
                rows={4}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Leg kort uit welke keuzes u heeft gemaakt."
              />
            </label>
            <button
              className="button primary full"
              disabled={!canSubmit}
              onClick={() =>
                submit({
                  final_answer: finalAnswer,
                  notes,
                  items: [
                    {
                      dimension: "AI-conclusie",
                      verdict,
                      comment: notes,
                    },
                  ],
                })
              }
            >
              Definitief antwoord indienen <Icon n="check" />
            </button>
            {!canSubmit && (
              <small className="review-blocked">
                Kies een oordeel, vul de toelichting in en rond alle vier
                controlepunten af voordat u het antwoord indient.
              </small>
            )}
          </div>
        </aside>
      </div>
    </section>
  );
}
