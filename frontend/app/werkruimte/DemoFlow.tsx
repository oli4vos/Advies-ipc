import type { Role } from "../lib/case-model";
import { Icon } from "./parts";

export function DemoFlow({
  role,
  view,
  onIntake,
  onBoard,
  onAdmin,
}: {
  role: Role;
  view: string;
  onIntake: () => void;
  onBoard: () => void;
  onAdmin: () => void;
}) {
  const steps =
    role === "advisor"
      ? ["Bekijk opdracht", "Toon interesse", "Beoordeel antwoord"]
      : role === "admin"
        ? ["Controleer casus", "Publiceer", "Bewaak kwaliteit"]
        : ["Deel uw vraag", "Kies specialist", "Ontvang advies"];
  const activeIndex =
    role === "customer"
      ? view === "home"
        ? 0
        : view === "intake" || view === "structured"
          ? 0
          : view === "dashboard" || view === "case"
            ? 1
            : 0
      : role === "advisor"
        ? view === "jobboard"
          ? 0
          : view === "review"
            ? 2
            : 1
        : view === "admin"
          ? 0
          : 1;

  return (
    <div className={`demo-flow ${role}${view === "home" ? " is-home" : ""}`} aria-label="Voortgang in demomodus">
      <div className="demo-flow-inner">
        <span className="demo-flow-label">{role === "customer" ? "KLANT" : role === "advisor" ? "ADVISEUR" : "BEHEERDER"} · DEMO</span>
        <div className="demo-flow-steps">
          {steps.map((step, index) => (
            <span className={index <= activeIndex ? "is-active" : ""} key={step}>
              <b>0{index + 1}</b> {step}
            </span>
          ))}
        </div>
        <button
          className="demo-flow-action"
          onClick={role === "advisor" ? onBoard : role === "admin" ? onAdmin : onIntake}
        >
          {role === "advisor" ? "Naar opdrachten" : role === "admin" ? "Naar controle" : "Start demo"} <Icon n="arrow" />
        </button>
      </div>
    </div>
  );
}
