import { useState } from "react";
import type { CaseActions } from "../hooks/use-case-workspace";
import type { ApiInformationRequest } from "../lib/api";
import type { CaseItem } from "../lib/case-model";
import { money, siteConfig } from "../platform/site";
import { workspaceLabels } from "../platform/workspace-labels";
import { Block, ExampleButton } from "./parts";
import { customerRequest, latestRequest, vatLabel } from "./status";

const copy = workspaceLabels.informationRequest;
const { examples } = siteConfig.demo;
const price = (cents: number) => `${money(cents)} ${vatLabel}`;
const joined = (...parts: Array<string | false>) => parts.filter(Boolean).join(" · ");

/** The demo has no evaluation, so it has no confidence to show. */
const confidence = ({ evaluation_confidence }: ApiInformationRequest) =>
  evaluation_confidence > 0 && copy.confidence(evaluation_confidence);

export function AskInformation({ item, ask }: { item: CaseItem; ask: CaseActions["askInformation"] }) {
  const [question, setQuestion] = useState("");
  return (
    <Block title={copy.askTitle} note={copy.askNote}>
      <p className="muted">{copy.askHelp}</p>
      <div className="field-heading">
        <label htmlFor="ask-information">{copy.askLabel}</label>
        <ExampleButton onClick={() => setQuestion(examples.informationQuestion)} />
      </div>
      <textarea
        id="ask-information"
        rows={3}
        value={question}
        onChange={(event) => setQuestion(event.target.value)}
        placeholder={copy.askPlaceholder}
      />
      <button
        className="button secondary full"
        disabled={question.trim().length < copy.minChars}
        onClick={async () => {
          if (await ask(item.id, question.trim())) setQuestion("");
        }}
      >
        {copy.askSubmit}
      </button>
    </Block>
  );
}

export function AnswerInformation({ item, actions }: { item: CaseItem; actions: CaseActions }) {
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
          <textarea
            id="answer-information"
            rows={4}
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
            placeholder={copy.answerPlaceholder}
          />
          <button
            className="button primary full"
            disabled={answer.trim().length < copy.minChars}
            onClick={() => actions.answerInformation(item.id, request.id, answer.trim())}
          >
            {copy.send}
          </button>
        </>
      )}
      {request.status === "ANSWERED" && (
        <button className="button primary full" onClick={() => actions.acceptFee(item.id, request.id)}>
          {copy.accept(surcharge)}
        </button>
      )}
    </Block>
  );
}

export function DecideInformation({ item, decide }: { item: CaseItem; decide: CaseActions["decideInformation"] }) {
  const request = latestRequest(item);
  if (!request) return null;
  const maximum = request.proposed_fee_delta_cents;
  return (
    <Block title={copy.adminTitle} note={copy.adminNote}>
      <div className="ai-box">
        <b>{request.question}</b>
        <p>{request.rationale}</p>
        <small>{joined(copy.proposal, confidence(request), `${copy.maximum} ${price(maximum)}`)}</small>
      </div>
      <p className="muted">{copy.adminHelp}</p>
      <div className="form-actions">
        <button className="button secondary" onClick={() => decide(item.id, request.id, false, 0)}>{copy.reject}</button>
        <button className="button primary" onClick={() => decide(item.id, request.id, true, maximum)}>{copy.approve}</button>
      </div>
    </Block>
  );
}
