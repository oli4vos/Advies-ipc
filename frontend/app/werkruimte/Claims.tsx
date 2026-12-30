import { useState } from "react";
import type { CaseActions } from "../hooks/use-case-workspace";
import type { CaseItem } from "../lib/case-model";
import { siteConfig } from "../platform/site";
import { Text } from "../platform/text";
import { workspaceLabels } from "../platform/workspace-labels";
import { ExampleButton, Icon } from "./parts";

const copy = workspaceLabels.claim;
const MAX_SHOWN = 3;

/** Expert: show interest with a short motivation. */
export function ClaimForm({ item, claim }: { item: CaseItem; claim: CaseActions["claim"] }) {
  const [message, setMessage] = useState("");
  return (
    <div className="claim-panel">
      <div className="field-heading">
        <label htmlFor="claim-message">{copy.title}</label>
        <ExampleButton onClick={() => setMessage(siteConfig.demo.examples.claimMessage)} />
      </div>
      <p className="muted">{copy.help}</p>
      <textarea
        id="claim-message"
        rows={4}
        value={message}
        onChange={(event) => setMessage(event.target.value)}
        placeholder={copy.placeholder}
      />
      <button
        className="button primary full"
        disabled={message.trim().length < copy.minChars}
        onClick={() => claim(item.id, message.trim())}
      >
        {copy.submit} <Icon n="arrow" />
      </button>
    </div>
  );
}

/** Customer: compare interested specialists and choose one. */
export function ClaimChoice({ item, choose }: { item: CaseItem; choose: CaseActions["choose"] }) {
  const claims = [...(item.claims ?? [])].sort((a, b) => b.match_score - a.match_score).slice(0, MAX_SHOWN);
  if (claims.length === 0) return null;
  return (
    <div className="claim-list" id="specialist-keuze" tabIndex={-1}>
      <p className="eyebrow">{copy.listTitle}</p>
      <p className="claim-intro">{copy.listIntro}</p>
      {claims.map((claim, index) => (
        <div className={`claim-card${index === 0 ? " recommended-claim" : ""}`} key={claim.id}>
          <span className="claim-rank">{index === 0 ? copy.recommended : copy.alternative(index)}</span>
          <b><Text value={claim.expert_name} /></b>
          <span>
            {claim.expert_specialisation}
            {claim.match_score > 0 && ` · ${copy.match(claim.match_score)}`}
          </span>
          <small>{claim.message || copy.noMessage}</small>
          <small className="verification-note"><Icon n="shield" /> {copy.unverified}</small>
          {claim.status === "PENDING_CUSTOMER" && (
            <button className="button secondary full" onClick={() => choose(item.id, claim.id)}>
              {index === 0 ? copy.chooseFirst : copy.chooseOther}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
