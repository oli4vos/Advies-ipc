import type { CaseItem } from "../lib/case-model";
import { workspaceLabels } from "../platform/workspace-labels";
import { Block, Icon } from "./parts";

const copy = workspaceLabels.answer;

/** Ids from the platform's answer contract that the customer must not miss. */
const KEY_SECTIONS = ["action_now", "deadline"];

export function DeliveredAnswer({ item, customer }: { item: CaseItem; customer: boolean }) {
  return (
    <Block id="definitief-antwoord" className="final-delivery" title={customer ? copy.title : copy.titleInternal} note={copy.note}>
      <div className="final-answer-box">
        <div className="ai-label"><Icon n="check" /> {copy.label}</div>
        {item.answerSections.length > 0 ? (
          item.answerSections.map((section) => (
            <section
              className={`answer-section${KEY_SECTIONS.includes(section.id) ? " is-key" : ""}`}
              key={section.id}
            >
              <h3>{section.label}</h3>
              <p>{section.text}</p>
            </section>
          ))
        ) : (
          <p>{item.finalAnswer}</p>
        )}
        <span>{copy.disclaimer}</span>
      </div>
    </Block>
  );
}
