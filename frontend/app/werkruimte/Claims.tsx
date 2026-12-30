import { useState } from "react";
import type { CaseActions } from "../hooks/use-case-workspace";
import type { ApiClaim } from "../lib/api";
import type { CaseItem } from "../lib/case-model";
import { siteConfig } from "../platform/site";
import { Text } from "../platform/text";
import { workspaceLabels } from "../platform/workspace-labels";
import { TEXT_LIMITS } from "../lib/limits";
import { LimitedTextarea } from "../platform/components/LimitedTextarea";
import { ActionButton, ExampleButton, Icon } from "./parts";

const copy = workspaceLabels.claim;
const MAX_SHOWN = 3;

/** Expert: show interest with a short motivation. */
export function ClaimForm({ item, busy, claim }: { item: CaseItem; busy: boolean; claim: CaseActions["claim"] }) {
  const [message, setMessage] = useState("");
  return (
    <div className="claim-panel">
      <div className="field-heading">
        <label htmlFor="claim-message">{copy.title}</label>
        <ExampleButton onClick={() => setMessage(siteConfig.demo.examples.claimMessage)} />
      </div>
      <p className="muted">{copy.help}</p>
      <LimitedTextarea
        id="claim-message"
        rows={4}
        max={TEXT_LIMITS.claimMessage}
        value={message}
        onChange={(event) => setMessage(event.target.value)}
        placeholder={copy.placeholder}
      />
      <ActionButton
        className="button primary full"
        busy={busy}
        disabled={message.trim().length < copy.minChars}
        onClick={() => claim(item.id, message.trim())}
      >
        {copy.submit} <Icon n="arrow" />
      </ActionButton>
    </div>
  );
}

const score = (claim: ApiClaim) => claim.match_score ?? 0;

/** Customer: compare interested specialists and choose one. */
export function ClaimChoice({ item, busy, choose }: { item: CaseItem; busy: boolean; choose: CaseActions["choose"] }) {
  const claims = [...(item.claims ?? [])].sort((a, b) => score(b) - score(a)).slice(0, MAX_SHOWN);
  if (claims.length === 0) return null;
  // Without scores nothing supports a recommendation, so none is shown.
  const scored = claims.some((claim) => score(claim) > 0);
  return (
    <div className="claim-list" id="specialist-keuze" tabIndex={-1}>
      <p className="eyebrow">{copy.listTitle}</p>
      <p className="claim-intro">{scored ? copy.listIntro : copy.listIntroUnscored}</p>
      {claims.map((claim, index) => (
        <div className={`claim-card${scored && index === 0 ? " recommended-claim" : ""}`} key={claim.id}>
          {scored && <span className="claim-rank">{index === 0 ? copy.recommended : copy.alternative(index)}</span>}
          <b><Text value={claim.expert_name} /></b>
          <span>
            {claim.expert_specialisation}
            {score(claim) > 0 && ` · ${copy.match(score(claim))}`}
          </span>
          <small>{claim.message || copy.noMessage}</small>
          <small className="verification-note"><Icon n="shield" /> {copy.unverified}</small>
          {claim.status === "PENDING_CUSTOMER" && (
            <ActionButton className="button secondary full" busy={busy} onClick={() => choose(item.id, claim.id)}>
              {!scored || index === 0 ? copy.chooseFirst : copy.chooseOther}
            </ActionButton>
          )}
        </div>
      ))}
    </div>
  );
}
