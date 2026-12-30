import type { CaseItem } from "../lib/case-model";
import { Text } from "../platform/text";
import { workspaceLabels } from "../platform/workspace-labels";
import { isReferred } from "./status";

const copy = workspaceLabels.route;

/** Why a question is free or referred, and where the customer can go. */
export function RouteBlock({ item }: { item: CaseItem }) {
  const referred = isReferred(item);
  return (
    <div className="route-block">
      {item.routeReason && (
        <div>
          <h3>{copy.reason}</h3>
          <p><Text value={item.routeReason} /></p>
        </div>
      )}
      {item.referral && (
        <div>
          <h3>{copy.referral}</h3>
          <p><Text value={item.referral} /></p>
        </div>
      )}
      {item.selfHelp && (
        <div>
          <h3>{copy.selfHelp}</h3>
          <p>
            <a href={item.selfHelp.url} target="_blank" rel="noreferrer">
              <Text value={item.selfHelp.label} /> <span aria-hidden="true">↗</span>
              <span className="sr-only"> ({copy.opensNewTab})</span>
            </a>
          </p>
        </div>
      )}
      {referred && !item.referral && !item.selfHelp && <p>{copy.noReferral}</p>}
      {!referred && <p>{copy.freeContinue}</p>}
    </div>
  );
}
