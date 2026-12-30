import { useState } from "react";
import type { CaseActions } from "../hooks/use-case-workspace";
import type { ApiInformationRequest } from "../lib/api";
import type { CaseItem } from "../lib/case-model";
import { money, siteConfig } from "../platform/site";
import { workspaceLabels } from "../platform/workspace-labels";
import { TEXT_LIMITS } from "../lib/limits";
import { LimitedTextarea } from "../platform/components/LimitedTextarea";
import { ActionButton, Block, ExampleButton } from "./parts";
import { customerRequest, openRequest, requestsToDecide, vatLabel } from "./status";

const copy = workspaceLabels.informationRequest;
const { examples } = siteConfig.demo;
const price = (cents: number) => `${money(cents)} ${vatLabel}`;
const joined = (...parts: Array<string | false>) => parts.filter(Boolean).join(" · ");

/** The demo has no evaluation, so it has no confidence to show. */
const confidence = ({ evaluation_confidence }: ApiInformationRequest) =>
  evaluation_confidence > 0 && copy.confidence(evaluation_confidence);

/** Every question to the customer with its status and answer, for expert and admin. */
export function InformationAnswers({ item }: { item: CaseItem }) {
  return item.informationRequests?.map((request) => (
    <div className="question information-answer" key={request.id}>
      <b>{request.question}</b>
      <small>{copy.status[request.status] ?? request.status}</small>
      {request.status !== "DECLINED" && (
        <p>
          <strong>{copy.customerAnswer}:</strong> {request.customer_answer || copy.noAnswer}
        </p>
      )}
    </div>
  ));
}

export function InformationOverview({ item }: { item: CaseItem }) {
  if (!item.informationRequests?.length) return null;
  return (
    <Block title={copy.overviewTitle} note={copy.overviewNote}>
      <InformationAnswers item={item} />
    </Block>
  );
}

export function AskInformation({ item, busy, ask }: { item: CaseItem; busy: boolean; ask: CaseActions["askInformation"] }) {
  const [question, setQuestion] = useState("");
  if (openRequest(item)) {
    return (
      <Block title={copy.openTitle}>
        <p className="muted">{copy.openHelp}</p>
      </Block>
    );
  }
  return (
    <Block title={copy.askTitle} note={copy.askNote}>
      <p className="muted">{copy.askHelp}</p>
      <div className="field-heading">
        <label htmlFor="ask-information">{copy.askLabel}</label>
        <ExampleButton onClick={() => setQuestion(examples.informationQuestion)} />
      </div>
      <LimitedTextarea
        id="ask-information"
        rows={3}
        max={TEXT_LIMITS.informationQuestion}
        value={question}
        onChange={(event) => setQuestion(event.target.value)}
        placeholder={copy.askPlaceholder}
      />
      <ActionButton
        className="button secondary full"
        busy={busy}
        disabled={question.trim().length < copy.minChars}
        onClick={async () => {
          if (await ask(item.id, question.trim())) setQuestion("");
        }}
      >
        {copy.askSubmit}
      </ActionButton>
    </Block>
  );
}

export function AnswerInformation({ item, busy, actions }: { item: CaseItem; busy: boolean; actions: CaseActions }) {
  const [answer, setAnswer] = useState("");
  const request = customerRequest(item);
  if (!request) return null;
  const surcharge = price(request.approved_fee_delta_cents);
  return (
    <Block id="aanvullende-informatie" title={copy.title} note={copy.note}>
      <div className="ai-box">
        <b>{request.question}</b>
        <p>{request.rationale}</p>
        <small>{joined(copy.decision, confidence(request), `${copy.surcharge} ${surcharge}`)}</small>
      </div>
      {request.customer_answer && (
        <div className="question">
          <small>{copy.yourAnswer}</small>
          <p>{request.customer_answer}</p>
        </div>
      )}
      {request.status === "PENDING_CUSTOMER" && (
        <>
          <div className="field-heading">
            <label htmlFor="answer-information">{copy.yourAnswer}</label>
            <ExampleButton onClick={() => setAnswer(examples.informationAnswer)} />
          </div>
          <LimitedTextarea
            id="answer-information"
            rows={4}
            max={TEXT_LIMITS.informationAnswer}
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
            placeholder={copy.answerPlaceholder}
          />
          <ActionButton
            className="button primary full"
            busy={busy}
            disabled={answer.trim().length < copy.minChars}
            onClick={() => actions.answerInformation(item.id, request.id, answer.trim())}
          >
            {copy.send}
          </ActionButton>
        </>
      )}
      {request.status === "ANSWERED" && (
        <ActionButton className="button primary full" busy={busy} onClick={() => actions.acceptFee(item.id, request.id)}>
          {copy.accept(surcharge)}
        </ActionButton>
      )}
    </Block>
  );
}

/** Admin: every request that waits for a decision, also when a newer one exists. */
export function DecideInformation({
  item,
  busy,
  decide,
}: {
  item: CaseItem;
  busy: boolean;
  decide: CaseActions["decideInformation"];
}) {
  return requestsToDecide(item).map((request) => {
    const maximum = request.proposed_fee_delta_cents;
    return (
      <Block title={copy.adminTitle} note={copy.adminNote} key={request.id}>
        <div className="ai-box">
          <b>{request.question}</b>
          <p>{request.rationale}</p>
          <small>{joined(copy.proposal, confidence(request), `${copy.maximum} ${price(maximum)}`)}</small>
        </div>
        <p className="muted">{copy.adminHelp}</p>
        <div className="form-actions">
          <ActionButton className="button secondary" busy={busy} onClick={() => decide(item.id, request.id, false, 0)}>
            {copy.reject}
          </ActionButton>
          <ActionButton className="button primary" busy={busy} onClick={() => decide(item.id, request.id, true, maximum)}>
            {copy.approve}
          </ActionButton>
        </div>
      </Block>
    );
  });
}
