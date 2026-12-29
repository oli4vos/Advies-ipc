import { useState } from "react";
import type { CaseItem, Role } from "../lib/case-model";
import { ExampleButton, formatFileSize, Icon } from "./parts";
import { caseDecision, nextStepForCase, statusText } from "./status";

export function CaseDetail({
  item,
  role,
  downloadAttachment,
  back,
  accept,
  pay,
  choose,
  askInformation,
  answerInformation,
  acceptInformationFee,
  decideInformation,
  review,
}: {
  item: CaseItem;
  role: Role;
  downloadAttachment: (attachmentId: string, filename: string) => void;
  back: () => void;
  accept: (message: string) => void;
  pay: () => void;
  choose: (id: string, claimId: string) => void;
  askInformation: (id: string, question: string) => void;
  answerInformation: (id: string, requestId: string, answer: string) => void;
  acceptInformationFee: (id: string, requestId: string) => void;
  decideInformation: (id: string, requestId: string, approve: boolean, feeDeltaCents?: number) => void;
  review: () => void;
}) {
  const customer = role === "customer";
  const [answer, setAnswer] = useState("");
  const [question, setQuestion] = useState("");
  const [claimMessage, setClaimMessage] = useState("Ik kan deze casus binnen één werkdag beoordelen en de broncontrole uitvoeren.");
  const decision = caseDecision(item, role);
  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  return (
    <section className="page">
      <div className="detail-head">
        <button className="back" onClick={back}>
          ← Terug
        </button>
        <div className="case-meta">
          <span className="case-code">{item.id}</span>
          <span className="category">{item.category}</span>
          <span className={`status ${item.status.toLowerCase()}`}>
            {statusText[item.status]}
          </span>
        </div>
        <h1>{item.title}</h1>
        <p className="detail-lead">{item.summary}</p>
      </div>
      <section className={`case-decision${decision.action ? " needs-action" : ""}`} aria-labelledby="case-decision-title">
        <div className="case-decision-copy">
          <span>{decision.label}</span>
          <h2 id="case-decision-title">{decision.title}</h2>
          <p>{decision.description}</p>
        </div>
        <div className="case-decision-context" aria-label="Kerngegevens">
          <span><small>Behandeltijd</small><b>{item.minutes}</b></span>
          <span><small>{role === "advisor" ? "Vergoeding" : "Prijs bij controle"}</small><b>€{item.fee}</b></span>
          <span><small>Ontbrekend</small><b>{item.missing} feit{item.missing === 1 ? "" : "en"}</b></span>
        </div>
        {decision.action === "pay" && (
          <button className="button primary" onClick={pay}>Controle starten en demobetaling uitvoeren <Icon n="lock" /></button>
        )}
        {decision.action === "specialist" && (
          <button className="button primary" onClick={() => scrollTo("specialist-keuze")}>Bekijk de specialist <Icon n="arrow" /></button>
        )}
        {decision.action === "information" && (
          <button className="button primary" onClick={() => scrollTo("aanvullende-informatie")}>Beantwoord de vraag <Icon n="arrow" /></button>
        )}
        {decision.action === "answer" && (
          <button className="button primary" onClick={() => scrollTo("definitief-antwoord")}>Lees het antwoord <Icon n="arrow" /></button>
        )}
      </section>
      <div className="detail-layout">
        <div className="detail-content">
          <section className="section-block">
            <div className="block-title">
              <span>01</span>
              <h2>Geanonimiseerde casus</h2>
              <small>zichtbaar voor adviseurs</small>
            </div>
            <div className="fact-grid">
              {item.facts.map((f, i) => (
                <div key={i}>
                  <small>Feit {i + 1}</small>
                  <p>{f}</p>
                </div>
              ))}
            </div>
            <div className="question">
              <small>Concrete adviesvraag</small>
              <p>{customer ? item.customerQuestion : item.anonymizedCustomerQuestion || item.customerQuestion}</p>
            </div>
          </section>
          {customer && item.attachments && item.attachments.length > 0 && (
            <section className="section-block">
              <div className="block-title">
                <span>02A</span>
                <h2>Privédocumenten</h2>
                <small>alleen zichtbaar voor u en de beveiligde opslag</small>
              </div>
              <div className="attachment-list" aria-label="Opgeslagen privédocumenten">
                {item.attachments.map((attachment) => (
                  <div className="attachment-row" key={attachment.id}>
                    <Icon n="file" />
                    <span>
                      <b>{attachment.name}</b>
                      <small>{formatFileSize(attachment.size)} · {attachment.remoteId ? "privé opgeslagen" : "lokaal geselecteerd"}</small>
                    </span>
                    {attachment.remoteId && (
                      <button type="button" className="text-button" onClick={() => downloadAttachment(attachment.remoteId!, attachment.name)}>
                        Download
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <small className="helper"><Icon n="shield" /> In deze proefversie is nog geen controle op virussen actief.</small>
            </section>
          )}
          <section className="section-block">
            <div className="block-title">
              <span>02</span>
              <h2>AI-conceptantwoord</h2>
              <small className="warning">altijd controleren</small>
            </div>
            <div className="ai-box">
              <div className="ai-label">
                <span className="pulse" /> EERSTE ANALYSE DOOR HET PLATFORM · DEMO
              </div>
              <p>{item.aiAnswer}</p>
              <div className="source-line">
                <Icon n="file" />
                <span>{item.source}</span>
                <small>{item.sourceType}</small>
              </div>
            </div>
            {item.externalAi && (
              <div className="external-box">
                <div className="ai-label">
                  INFORMATIE VAN DE KLANT · AI-ANTWOORD UIT ANDERE BRON
                </div>
                <p>{customer ? item.externalAi : item.anonymizedExternalAi || item.externalAi}</p>
                <small>
                  Dit is door de klant aangeleverde informatie. Het platform neemt de
                  inhoud niet automatisch over.
                </small>
              </div>
            )}
          </section>
          <section className="section-block">
            <div className="block-title">
              <span>03</span>
              <h2>Bronnen & onzekerheid</h2>
            </div>
            <div className="source-card">
              <div>
                <b>{item.source}</b>
                <span>{item.sourceType} · demo-verwijzing</span>
              </div>
              <span className="confidence">Te controleren</span>
            </div>
            <p className="muted">
              De demo gebruikt gemarkeerde bronverwijzingen. Een adviseur moet
              actuele wet- en regelgeving en ontbrekende feiten controleren.
            </p>
          </section>
          {customer && item.status === "DELIVERED" && item.finalAnswer && (
            <section className="section-block final-delivery" id="definitief-antwoord">
              <div className="block-title">
                <span>04</span>
                <h2>Definitief gecontroleerd antwoord</h2>
                <small className="confidence">menselijke beoordeling afgerond</small>
              </div>
              <div className="final-answer-box">
                <div className="ai-label">
                  <Icon n="check" /> ADVISEURSCONTROLE · DEFINITIEF
                </div>
                <p>{item.finalAnswer}</p>
                <span>
                  Dit antwoord is gebaseerd op de geanonimiseerde casus en is
                  door de adviseur gecontroleerd. De demo is geen professioneel
                  advies of beveiligde productieomgeving.
                </span>
              </div>
            </section>
          )}
          {role === "advisor" &&
            (item.status === "PAID" || item.status === "IN_REVIEW") && (
              <section className="section-block">
                <div className="block-title">
                  <span>04</span>
                  <h2>Ontbrekend feit signaleren</h2>
                  <small>toeslag alleen na beoordeling door het platform</small>
                </div>
                <p className="muted">
                  Stel alleen een vraag die noodzakelijk is voor een verantwoord oordeel.
                  De vaste beoordelingsregels bepalen eerst of een toeslag gerechtvaardigd is.
                </p>
                <div className="field-heading">
                  <span>Vraag aan de klant</span>
                  <ExampleButton
                    onClick={() =>
                      setQuestion(
                        "Kunt u de loonstroken van beide werkgevers over 2025 aanleveren?",
                      )
                    }
                  />
                </div>
                <textarea
                  rows={3}
                  value={question}
                  onChange={(event) => setQuestion(event.target.value)}
                  placeholder="Bijvoorbeeld: kunt u de loonstroken van beide werkgevers aanleveren?"
                />
                <button
                  className="button secondary full"
                  disabled={question.trim().length < 10}
                  onClick={() => {
                    askInformation(item.id, question);
                    setQuestion("");
                  }}
                >
                  Vraag laten beoordelen
                </button>
              </section>
            )}
          {customer && item.informationRequests?.at(-1) && (
            <section className="section-block" id="aanvullende-informatie">
              <div className="block-title">
                <span>04</span>
                <h2>Aanvullende informatie</h2>
                <small>alleen noodzakelijk indien gemarkeerd</small>
              </div>
              <div className="ai-box">
                <b>{item.informationRequests.at(-1)?.question}</b>
                <p>{item.informationRequests.at(-1)?.rationale}</p>
                {item.informationRequests.at(-1)?.required_for_assessment && (
                  <small>
                    Beslissing van het platform · {item.informationRequests.at(-1)?.evaluation_confidence}% zekerheid · toeslag €{((item.informationRequests.at(-1)?.approved_fee_delta_cents || 0) / 100).toFixed(2)}
                  </small>
                )}
              </div>
              {item.informationRequests.at(-1)?.status === "PENDING_CUSTOMER" && (
                <>
                  <div className="field-heading">
                    <span>Uw antwoord</span>
                    <ExampleButton
                      onClick={() =>
                        setAnswer(
                          "Ik lever de loonstroken van beide werkgevers over 2025 aan. De namen en contactgegevens zijn afgeschermd.",
                        )
                      }
                    />
                  </div>
                  <textarea
                    rows={4}
                    value={answer}
                    onChange={(event) => setAnswer(event.target.value)}
                    placeholder="Geef alleen de informatie die voor deze vraag nodig is."
                  />
                  <button
                    className="button primary full"
                    disabled={answer.trim().length < 10}
                    onClick={() => {
                      answerInformation(item.id, item.informationRequests!.at(-1)!.id, answer);
                      setAnswer("");
                    }}
                  >
                    Informatie versturen
                  </button>
                </>
              )}
              {item.informationRequests.at(-1)?.status === "ANSWERED" && (
                <button
                  className="button primary full"
                  onClick={() => acceptInformationFee(item.id, item.informationRequests!.at(-1)!.id)}
                >
                  Akkoord met noodzakelijke toeslag
                </button>
              )}
            </section>
          )}
          {role === "admin" && item.informationRequests?.at(-1)?.status === "PENDING_PLATFORM_REVIEW" && (
            <section className="section-block">
              <div className="block-title">
                <span>04</span>
                <h2>Platformcontrole toeslag</h2>
                <small>menselijke beslissing vereist</small>
              </div>
              <div className="ai-box">
                <b>{item.informationRequests.at(-1)?.question}</b>
                <p>{item.informationRequests.at(-1)?.rationale}</p>
                <small>
                  Voorstel op basis van vaste regels · {item.informationRequests.at(-1)?.evaluation_confidence}% zekerheid · maximaal €{((item.informationRequests.at(-1)?.proposed_fee_delta_cents || 0) / 100).toFixed(2)}
                </small>
              </div>
              <p className="muted">
                Keur alleen goed wanneer de vraag noodzakelijk is voor een verantwoord oordeel. De klant ziet de vraag en toeslag pas na deze beslissing.
              </p>
              <div className="form-actions">
                <button
                  className="button secondary"
                  onClick={() => decideInformation(item.id, item.informationRequests!.at(-1)!.id, false)}
                >
                  Afwijzen
                </button>
                <button
                  className="button primary"
                  onClick={() =>
                    decideInformation(
                      item.id,
                      item.informationRequests!.at(-1)!.id,
                      true,
                      item.informationRequests!.at(-1)!.proposed_fee_delta_cents,
                    )
                  }
                >
                  Noodzaak en toeslag goedkeuren
                </button>
              </div>
            </section>
          )}
        </div>
        <aside className="detail-aside">
          <div className="summary-panel">
            <p className="eyebrow">OPDRACHT IN HET KORT</p>
            {[
              ["Type klant", item.clientType],
              ["Belastingjaar", item.year],
              ["Complexiteit", item.complexity],
              ["Geschatte tijd", item.minutes],
              [role === "advisor" ? "Vergoeding" : role === "customer" ? "Vaste demoprijs excl. btw" : "Opdrachtwaarde", `€${item.fee}`],
              ["Ontbrekende feiten", String(item.missing)],
            ].map(([a, b]) => (
              <div className="summary-row" key={a}>
                <span>{a}</span>
                <b className={a === "Ontbrekende feiten" ? "orange" : ""}>
                  {b}
                </b>
              </div>
            ))}
            {role === "advisor" && item.status === "PUBLISHED" && (
              <div className="claim-panel">
                <div className="field-heading">
                  <span>Uw reactie op deze casus</span>
                  <ExampleButton onClick={() => setClaimMessage("Deze casus sluit aan op mijn ervaring met meerdere dienstbetrekkingen. Ik kan de broncontrole binnen één werkdag uitvoeren.")} />
                </div>
                <p className="muted">Laat kort zien waarom deze opdracht bij uw profiel past. De klant ziet dit bericht voordat hij een adviseur kiest.</p>
                <textarea rows={4} value={claimMessage} onChange={(event) => setClaimMessage(event.target.value)} placeholder="Waarom past deze casus bij uw expertise?" />
                <button className="button primary full" disabled={claimMessage.trim().length < 20} onClick={() => accept(claimMessage.trim())}>
                  Interesse tonen <Icon n="arrow" />
                </button>
              </div>
            )}
            {customer && item.status === "CLAIMED" && item.claims?.length ? (
              <div className="claim-list" id="specialist-keuze">
                <p className="eyebrow">SPECIALIST VOOR DEZE VRAAG</p>
                <p className="claim-intro">Wij tonen eerst de specialist die inhoudelijk het beste past. Alleen als er een reëel alternatief is, staat dat eronder.</p>
                {[...item.claims]
                  .sort((left, right) => right.match_score - left.match_score)
                  .slice(0, 3)
                  .map((claim, index) => (
                  <div className={`claim-card${index === 0 ? " recommended-claim" : ""}`} key={claim.id}>
                    <span className="claim-rank">{index === 0 ? "AANBEVOLEN" : `ALTERNATIEF ${index}`}</span>
                    <b>{claim.expert_name}</b>
                    <span>
                      {claim.expert_specialisation} · {claim.expert_rating.toFixed(1)} van 5 · {claim.match_score}% aansluiting
                    </span>
                    <small>{claim.message || "Beschikbaar voor deze casus."}</small>
                    <small className="verification-note"><Icon n="shield" /> Demo-profiel — identiteit, vakbekwaamheid en verzekering moeten vóór de uiteindelijke versie worden gecontroleerd.</small>
                    {claim.status === "PENDING_CUSTOMER" && (
                      <button className="button secondary full" onClick={() => choose(item.id, claim.id)}>
                        {index === 0 ? "Kies aanbevolen specialist" : "Kies dit alternatief"}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : null}
            {role === "advisor" &&
              (item.status === "PAID" || item.status === "IN_REVIEW") && (
                <button className="button primary full" onClick={review}>
                  Open beoordelingsomgeving <Icon n="arrow" />
                </button>
              )}
            {customer && item.status === "DELIVERED" && (
              <div className="delivered">
                <Icon n="check" />
                <b>Antwoord beschikbaar</b>
                <span>Het gecontroleerde antwoord staat klaar.</span>
              </div>
            )}
          </div>
          {role === "advisor" && (
            <div className="match-panel">
              <div className="match-score">
                {item.match}
                <small>%</small>
              </div>
              <div>
                <b>Waarom past dit?</b>
                <p>
                  De casus valt binnen loonheffingen en sluit aan op uw voorkeur
                  voor {item.minutes} opdrachten.
                </p>
              </div>
            </div>
          )}
          <div className="next-step-panel">
            <p className="eyebrow">WAT GEBEURT ER NU?</p>
            <strong>{nextStepForCase(item)}</strong>
            <span>De statusgeschiedenis hieronder laat zien wat al is afgerond.</span>
          </div>
          <details className="timeline timeline-disclosure">
            <summary>
              <span>STATUSGESCHIEDENIS</span>
              <small>{item.history.length} momenten</small>
            </summary>
            <div className="timeline-list">
              {item.history.map((h, i) => (
                <div className="timeline-item" key={i}>
                  <span className={i === 0 ? "dot current" : "dot"} />
                  <div>
                    <b>{h.label}</b>
                    <small>{h.date}</small>
                  </div>
                </div>
              ))}
            </div>
          </details>
        </aside>
      </div>
    </section>
  );
}
