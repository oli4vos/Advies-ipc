import type { CaseActions } from "../hooks/use-case-workspace";
import type { CaseItem, Role } from "../lib/case-model";
import { Text } from "../platform/text";
import { workspaceLabels } from "../platform/workspace-labels";
import { ClaimChoice, ClaimForm } from "./Claims";
import { DeliveredAnswer } from "./DeliveredAnswer";
import { AnswerInformation, AskInformation, DecideInformation } from "./InformationRequests";
import { Block, formatFileSize, goTo, Icon } from "./parts";
import { RouteBlock } from "./RouteBlock";
import {
  canReview,
  caseDecision,
  customerStatusLabel,
  feeText,
  isClaimable,
  isFreeRoute,
  isReferred,
  needsPlatformDecision,
  nextStepForCase,
  statusText,
  vatLabel,
  type DecisionAction,
} from "./status";

const copy = workspaceLabels.detail;
const actionLabels = workspaceLabels.decision.actions;

export function CaseDetail({
  item,
  role,
  actions,
  downloadAttachment,
  back,
  checkStructure,
  review,
}: {
  item: CaseItem;
  role: Role;
  actions: CaseActions;
  downloadAttachment: (code: string, attachmentId: string, filename: string) => void;
  back: () => void;
  checkStructure: () => void;
  review: () => void;
}) {
  const customer = role === "customer";
  const referred = isReferred(item);
  const decision = caseDecision(item, role);
  const question = customer ? item.customerQuestion : item.anonymizedCustomerQuestion || item.customerQuestion;
  const externalAi = customer ? item.externalAi : item.anonymizedExternalAi || item.externalAi;
  const delivered = item.status === "DELIVERED" && (item.answerSections.length > 0 || Boolean(item.finalAnswer));
  const fee = item.fee > 0 ? `${feeText(item)} ${vatLabel}` : feeText(item);

  const perform: Record<DecisionAction, () => void> = {
    check: checkStructure,
    continueToExpert: checkStructure,
    specialist: () => goTo("specialist-keuze"),
    pay: () => void actions.pay(item.id, item.status === "AWAITING_INFORMATION_PAYMENT"),
    information: () => goTo("aanvullende-informatie"),
    acceptFee: () => goTo("aanvullende-informatie"),
    answer: () => goTo("definitief-antwoord"),
    review,
    publish: () => void actions.publish(item.id),
  };

  const rows: Array<[string, string]> = [
    [copy.topic, item.category],
    [copy.clientType, item.clientType],
    ...item.intakeSummary.map(({ label, value }): [string, string] => [label, value]),
    ...(referred
      ? []
      : ([
          [copy.complexity, item.complexity],
          [copy.time, item.minutes],
          [copy.responseTime, item.deadline],
          [customer ? copy.price : copy.fee, fee],
          [copy.missing, workspaceLabels.missingFacts(item.missing)],
        ] satisfies Array<[string, string]>)),
  ];

  return (
    <section className="page">
      <div className="detail-head">
        <button className="back" onClick={back}>← {copy.back}</button>
        <div className="case-meta">
          <span className="case-code">{item.id}</span>
          <span className="category">{item.category}</span>
          <span className={`status ${item.status.toLowerCase()}`}>{customer ? customerStatusLabel(item) : statusText[item.status]}</span>
        </div>
        <h1>{item.title}</h1>
        <p className="detail-lead">{item.summary}</p>
      </div>
      <section className={`case-decision${decision.action ? " needs-action" : ""}`} aria-labelledby="case-decision-title">
        <div className="case-decision-copy">
          <span>{decision.label}</span>
          <h2 id="case-decision-title">{decision.title}</h2>
          <p>{decision.text}</p>
        </div>
        {!referred && (
          <div className="case-decision-context" role="group" aria-label={copy.keyFacts}>
            <span><small>{copy.time}</small><b>{item.minutes}</b></span>
            <span><small>{customer ? copy.price : copy.fee}</small><b>{fee}</b></span>
            <span><small>{copy.missing}</small><b>{workspaceLabels.missingFacts(item.missing)}</b></span>
          </div>
        )}
        {decision.action && (
          <button className="button primary" onClick={perform[decision.action]}>
            {actionLabels[decision.action]} <Icon n={decision.action === "pay" ? "lock" : "arrow"} />
          </button>
        )}
      </section>
      <div className="detail-layout">
        <div className="detail-content">
          {(referred || isFreeRoute(item)) && (
            <Block title={referred ? actionLabels.route : workspaceLabels.dashboard.groups.free}>
              <RouteBlock item={item} />
            </Block>
          )}
          {delivered && <DeliveredAnswer item={item} customer={customer} />}
          {customer && !referred && <AnswerInformation item={item} actions={actions} />}
          {role === "admin" && needsPlatformDecision(item) && (
            <DecideInformation item={item} decide={actions.decideInformation} />
          )}
          <Block title={copy.anonymised} note={referred ? copy.notShared : copy.anonymisedNote}>
            <div className="fact-grid">
              {item.facts.map((fact, index) => (
                <div key={index}>
                  <small>{copy.fact(index + 1)}</small>
                  <p>{fact}</p>
                </div>
              ))}
            </div>
            <div className="question">
              <small>{copy.concreteQuestion}</small>
              <p>{question}</p>
            </div>
          </Block>
          {customer && Boolean(item.attachments?.length) && (
            <Block title={copy.documents} note={copy.documentsNote}>
              <div className="attachment-list" role="group" aria-label={copy.documentsAria}>
                {item.attachments?.map(({ id, name, size, remoteId }) => (
                  <div className="attachment-row" key={id}>
                    <Icon n="file" />
                    <span>
                      <b>{name}</b>
                      <small>{formatFileSize(size)} · {remoteId ? copy.documentStored : copy.documentLocal}</small>
                    </span>
                    {remoteId && (
                      <button type="button" className="text-button" onClick={() => downloadAttachment(item.id, remoteId, name)}>
                        {copy.download}
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <small className="helper"><Icon n="shield" /> {copy.documentsWarning}</small>
            </Block>
          )}
          <Block title={copy.aiTitle} note={copy.aiNote}>
            <div className="ai-box">
              <div className="ai-label"><span className="pulse" /> {copy.aiLabel}</div>
              <p><Text value={item.aiAnswer} /></p>
              <div className="source-line">
                <Icon n="file" />
                <span><Text value={item.source} /></span>
                <small>{item.sourceType}</small>
              </div>
            </div>
            {externalAi && (
              <div className="external-box">
                <div className="ai-label">{copy.externalLabel}</div>
                <p>{externalAi}</p>
                <small>{copy.externalNote}</small>
              </div>
            )}
          </Block>
          <Block title={copy.sources}>
            <div className="source-card">
              <div>
                <b><Text value={item.source} /></b>
                <span>{item.sourceType} · {copy.sourceDemo}</span>
              </div>
              <span className="confidence">{copy.sourceToCheck}</span>
            </div>
            <p className="muted">{copy.sourcesNote}</p>
          </Block>
          {role === "advisor" && canReview(item) && <AskInformation item={item} ask={actions.askInformation} />}
        </div>
        <aside className="detail-aside">
          <div className="summary-panel">
            <p className="eyebrow">{copy.summary}</p>
            {rows.map(([label, value]) => (
              <div className="summary-row" key={label}>
                <span>{label}</span>
                <b>{value}</b>
              </div>
            ))}
            {role === "advisor" && isClaimable(item) && <ClaimForm item={item} claim={actions.claim} />}
            {customer && item.status === "CLAIMED" && <ClaimChoice item={item} choose={actions.choose} />}
          </div>
          {role === "advisor" && (
            <div className="match-panel">
              {item.match > 0 && <div className="match-score">{item.match}<small>%</small></div>}
              <div>
                <b>{copy.matchTitle}</b>
                <p>{copy.match(item.category, item.minutes)}</p>
              </div>
            </div>
          )}
          {customer && (
            <div className="next-step-panel">
              <p className="eyebrow">{copy.nextTitle}</p>
              <strong>{nextStepForCase(item)}</strong>
              <span>{copy.nextNote}</span>
            </div>
          )}
          <details className="timeline timeline-disclosure">
            <summary>
              <span>{copy.history}</span>
              <small>{copy.moments(item.history.length)}</small>
            </summary>
            <div className="timeline-list">
              {item.history.map((event, index) => (
                <div className="timeline-item" key={index}>
                  <span className={index === 0 ? "dot current" : "dot"} />
                  <div>
                    <b>{event.label}</b>
                    <small>{event.date}</small>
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
