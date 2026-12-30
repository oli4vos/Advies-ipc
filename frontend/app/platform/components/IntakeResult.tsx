import Link from "next/link";
import type { IntakeResult } from "../../lib/intake-mapper";
import { bandForFee, brand, domain, money, paths, platform, topicById } from "../site";
import { labels } from "../labels";
import { Text } from "../text";

/** Route-check result after submit (API mode or the labelled demo preview). */
export function IntakeResultView({
  result,
  onReset,
  onRetryUploads,
  retrying,
}: {
  result: IntakeResult;
  onReset: () => void;
  onRetryUploads: () => void;
  retrying: boolean;
}) {
  const route = platform.routes[result.route];
  const band = bandForFee(result.feeCents);
  const topic = topicById(result.topicId);
  // A referred question is not assessed here: open points or a first
  // orientation on a topic of this domain would point the wrong way.
  const referred = result.route === "OUT_OF_SCOPE";

  return (
    <div className="lp-result">
      {result.mode === "demo" && (
        <p className="lp-result-demo" role="note">
          <b>{labels.intake.demoBadge}</b> {labels.intake.demoText}
        </p>
      )}

      <div className={`lp-result-route lp-route-${result.route.toLowerCase()}`}>
        <p className="lp-eyebrow"><Text value={brand.copy.intake.resultTitle} /></p>
        <h2 tabIndex={-1} id="lp-result-title"><Text value={route.label} /></h2>
        <p><Text value={route.description} /></p>
        {(topic || result.caseCode) && (
          <p className="lp-result-meta">
            {topic && <span><Text value={topic.label} /></span>}
            {result.caseCode && <span>{labels.intake.caseCode}: {result.caseCode}</span>}
          </p>
        )}
      </div>

      {result.failedUploads.length > 0 && (
        <section className="lp-upload-failed" role="alert">
          <h3>{labels.intake.uploadFailedTitle}</h3>
          <p>{labels.intake.uploadFailedText}</p>
          <ul>
            {result.failedUploads.map(({ attachment, reason }) => (
              <li key={attachment.id}><b>{attachment.name}</b>{reason && ` · ${reason}`}</li>
            ))}
          </ul>
          <button type="button" className="lp-button lp-button-secondary" onClick={onRetryUploads} disabled={retrying}>
            {retrying ? labels.intake.uploadRetrying : labels.intake.uploadRetry}
          </button>
        </section>
      )}

      {result.routeReason && (
        <section className="lp-result-block">
          <h3>{labels.intake.routeReason}</h3>
          <p><Text value={result.routeReason} /></p>
        </section>
      )}

      {result.referral && (
        <section className="lp-result-block">
          <h3>{labels.intake.referral}</h3>
          <p><Text value={result.referral} /></p>
        </section>
      )}

      {result.selfHelp && (
        <section className="lp-result-block">
          <h3>{labels.intake.selfHelp}</h3>
          <p>
            <a href={result.selfHelp.url} target="_blank" rel="noreferrer">
              <Text value={result.selfHelp.label} /> ↗
            </a>
          </p>
        </section>
      )}

      {!referred && result.missing.length > 0 && (
        <section className="lp-result-block">
          <h3>{labels.intake.missing}</h3>
          <ul>
            {result.missing.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      )}

      {!referred && result.orientation && (
        <section className="lp-result-block lp-result-orientation">
          <h3>{labels.intake.orientation}</h3>
          <p><Text value={result.orientation} /></p>
          <p className="lp-footnote"><Text value={domain.orientation.disclaimer} /></p>
        </section>
      )}

      {result.route === "EXPERT" && Boolean(result.feeCents || result.feeFromCents) && (
        <section className="lp-result-block lp-result-price">
          <h3>{labels.intake.price}</h3>
          {result.feeCents ? (
            <p>
              {band && <span><Text value={band.label} />: </span>}
              <strong>{money(result.feeCents)}</strong>
            </p>
          ) : (
            <p>
              {labels.priceFrom} <strong>{money(result.feeFromCents || 0)}</strong>
            </p>
          )}
          <p className="lp-footnote"><Text value={brand.copy.pricing.footnote} /></p>
        </section>
      )}

      <div className="lp-actions">
        {brand.links.workspace && (
          <Link
            className="lp-button lp-button-primary"
            href={result.caseCode ? paths.workspaceCase(result.caseCode) : paths.workspace}
          >
            {referred ? labels.intake.toWorkspaceReferred : labels.intake.toWorkspace}
          </Link>
        )}
        <button type="button" className="lp-button lp-button-secondary" onClick={onReset}>
          {labels.intake.newQuestion}
        </button>
      </div>
    </div>
  );
}
