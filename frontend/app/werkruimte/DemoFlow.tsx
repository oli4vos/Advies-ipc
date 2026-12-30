import Link from "next/link";
import type { Role } from "../lib/case-model";
import { brand, paths } from "../platform/site";
import { Text } from "../platform/text";
import { workspaceLabels } from "../platform/workspace-labels";
import { Icon } from "./parts";
import type { View } from "./WorkspaceShell";

const { flow, roles } = workspaceLabels;

const activeStep: Record<View, number> = {
  structured: 0,
  dashboard: 1,
  case: 1,
  jobboard: 0,
  review: 2,
  admin: 0,
};

export function DemoFlow({ role, view, show }: { role: Role; view: View; show: (view: View) => void }) {
  return (
    <div className="demo-flow" role="group" aria-label={flow.aria}>
      <div className="demo-flow-inner">
        <span className="demo-flow-label">{roles[role]} · {flow.demo}</span>
        <div className="demo-flow-steps">
          {flow.steps[role].map((step, index) => (
            <span className={index <= activeStep[view] ? "is-active" : ""} key={step}>
              <b>0{index + 1}</b> {step}
            </span>
          ))}
        </div>
        {role === "customer" ? (
          <Link className="demo-flow-action" href={paths.ask}>
            <Text value={brand.copy.nav.ask} /> <Icon n="arrow" />
          </Link>
        ) : (
          <button className="demo-flow-action" onClick={() => show(role === "advisor" ? "jobboard" : "admin")}>
            {role === "advisor" ? flow.toBoard : flow.toControl} <Icon n="arrow" />
          </button>
        )}
      </div>
    </div>
  );
}
