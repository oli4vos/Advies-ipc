import { platform, routeIds } from "../site";
import { labels } from "../labels";
import { Text } from "../text";

/** The three possible outcomes of the free route check (platform.routes). */
export function RouteExplainer({ title = labels.routesTitle }: { title?: string }) {
  return (
    <div className="lp-routes">
      <p className="lp-routes-title">{title}</p>
      <ol>
        {routeIds.map((id, index) => (
          <li key={id} className={`lp-route lp-route-${id.toLowerCase()}`}>
            <span className="lp-route-index" aria-hidden="true">{index + 1}</span>
            <div>
              <strong><Text value={platform.routes[id].label} /></strong>
              <p><Text value={platform.routes[id].description} /></p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
