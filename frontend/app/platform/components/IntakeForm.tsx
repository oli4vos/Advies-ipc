"use client";
import Link from "next/link";
import { useEffect, useRef, type FormEvent } from "react";
import { useIntake } from "../../hooks/use-intake";
import { TEXT_LIMITS } from "../../lib/limits";
import { brand, domain, paths, topicById, topics } from "../site";
import type { IntakeQuestion } from "../types";
import { labels } from "../labels";
import { Text, plainText } from "../text";
import { DocumentPicker } from "./DocumentPicker";
import { IntakeResultView } from "./IntakeResult";
import { LimitedTextarea } from "./LimitedTextarea";

/** The result has its own address, so a link to the empty form is a real navigation. */
export const RESULT_PARAM = "uitkomst";

function FieldMeta({ id, help, error }: { id: string; help?: string; error?: string }) {
  return (
    <>
      {help && <span className="lp-help" id={`${id}-help`}><Text value={help} /></span>}
      {error && <span className="lp-error" id={`${id}-error`} role="alert">{error}</span>}
    </>
  );
}

function describedBy(id: string, help?: string, error?: string) {
  return [help ? `${id}-help` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined;
}

function ChoiceGroup({
  name,
  legend,
  options,
  value,
  onChange,
  required,
  help,
  error,
}: {
  name: string;
  legend: string;
  options: Array<{ value: string; label: string }>;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  help?: string;
  error?: string;
}) {
  const id = `lp-q-${name}`;
  return (
    <fieldset className="lp-field" aria-describedby={describedBy(id, help, error)} aria-invalid={error ? true : undefined}>
      <legend>
        <Text value={legend} /> <RequiredMark required={required} />
      </legend>
      <div className="lp-chips">
        {options.map((option) => (
          <label key={option.value} className={`lp-chip${value === option.value ? " is-selected" : ""}`}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            <span><Text value={option.label} /></span>
          </label>
        ))}
      </div>
      <FieldMeta id={id} help={help} error={error} />
    </fieldset>
  );
}

function RequiredMark({ required }: { required?: boolean }) {
  return <small className="lp-mark">({required ? labels.intake.requiredMark : labels.intake.optionalMark})</small>;
}

function IntakeQuestionField({
  question,
  value,
  onChange,
  error,
}: {
  question: IntakeQuestion;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  const id = `lp-q-${question.id}`;
  if (question.type === "choice" || question.type === "yesno") {
    const options =
      question.type === "yesno"
        ? [
            { value: "yes", label: labels.intake.yes },
            { value: "no", label: labels.intake.no },
          ]
        : question.options || [];
    return (
      <ChoiceGroup
        name={question.id}
        legend={question.label}
        options={options}
        value={value}
        onChange={onChange}
        required={question.required}
        help={question.help}
        error={error}
      />
    );
  }
  return (
    <div className="lp-field">
      <label htmlFor={id}>
        <Text value={question.label} /> <RequiredMark required={question.required} />
      </label>
      <input
        id={id}
        type={question.type === "date" ? "date" : "text"}
        maxLength={question.type === "date" ? undefined : TEXT_LIMITS.intakeAnswer}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, question.help, error)}
      />
      <FieldMeta id={id} help={question.help} error={error} />
    </div>
  );
}

/** The only intake of the product: situation, question, domain questions, documents. */
export function IntakeForm({
  initialTopicId,
  resultInUrl = false,
}: {
  initialTopicId?: string | null;
  resultInUrl?: boolean;
}) {
  const copy = brand.copy.intake;
  const intake = useIntake(initialTopicId);
  const { values, setField, setAnswer, errors, status, result, publicDemo } = intake;
  const resultRef = useRef<HTMLDivElement>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  const messages = Object.values(errors);

  const { reset } = intake;
  const resultShown = useRef(false);
  useEffect(() => {
    if (status !== "done") resultShown.current = false;
    else if (resultInUrl) resultShown.current = true;
    else if (resultShown.current) reset();
  }, [reset, resultInUrl, status]);

  const newQuestion = () => {
    window.history.replaceState(null, "", window.location.pathname);
    reset();
    window.scrollTo(0, 0);
  };

  useEffect(() => {
    if (status === "done") resultRef.current?.querySelector<HTMLElement>("#lp-result-title")?.focus();
  }, [status]);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (await intake.submit()) {
      const params = new URLSearchParams(window.location.search);
      params.set(RESULT_PARAM, "1");
      window.history.pushState(null, "", `${window.location.pathname}?${params}`);
    } else {
      requestAnimationFrame(() => summaryRef.current?.focus());
    }
  };

  if (status === "done" && result) {
    return (
      <div ref={resultRef}>
        <IntakeResultView
          result={result}
          onReset={newQuestion}
          onRetryUploads={intake.retryUploads}
          retrying={intake.retrying}
        />
      </div>
    );
  }

  const selectedTopic = topicById(values.topicId);

  return (
    <form className="lp-form" onSubmit={onSubmit} noValidate>
      <div className="lp-draft">
        <p role="status">{intake.draftRestored ? labels.intake.draftRestored : labels.intake.draftNote}</p>
        <button type="button" className="lp-link-button" onClick={intake.fillExample}>
          <Text value={copy.example} />
        </button>
        {intake.hasDraft && (
          <button type="button" className="lp-link-button" onClick={intake.reset}>{labels.intake.draftClear}</button>
        )}
      </div>

      <ChoiceGroup
        name="topic"
        legend={copy.topicLabel}
        options={topics.map((topic) => ({ value: topic.id, label: topic.label }))}
        value={values.topicId}
        onChange={(topicId) => setField("topicId", topicId)}
        required
      />
      {selectedTopic && (
        <p className="lp-topic-hint" aria-live="polite">
          <b>{labels.intake.selectedTopic}:</b> <Text value={selectedTopic.description} />
        </p>
      )}

      <div className="lp-field">
        <label htmlFor="lp-situation">
          <Text value={copy.situationLabel} /> <RequiredMark required />
        </label>
        <LimitedTextarea
          id="lp-situation"
          rows={7}
          max={TEXT_LIMITS.situation}
          value={values.situation}
          onChange={(event) => setField("situation", event.target.value)}
          aria-invalid={errors.situation ? true : undefined}
          aria-describedby={describedBy("lp-situation", copy.situationHelp, errors.situation)}
        />
        <FieldMeta id="lp-situation" help={copy.situationHelp} error={errors.situation} />
      </div>

      <div className="lp-field">
        <label htmlFor="lp-question">
          <Text value={copy.questionLabel} /> <RequiredMark />
        </label>
        <input
          id="lp-question"
          type="text"
          maxLength={TEXT_LIMITS.question}
          value={values.question}
          placeholder={plainText(domain.orientation.defaultQuestion)}
          onChange={(event) => setField("question", event.target.value)}
        />
      </div>

      {domain.intakeQuestions.map((question) => (
        <IntakeQuestionField
          key={question.id}
          question={question}
          value={values.answers[question.id] || ""}
          onChange={(value) => setAnswer(question.id, value)}
          error={errors[question.id]}
        />
      ))}

      <div className="lp-field lp-field-external">
        <label htmlFor="lp-external-ai">
          <Text value={copy.externalAiLabel} />
        </label>
        <LimitedTextarea
          id="lp-external-ai"
          rows={4}
          max={TEXT_LIMITS.externalAi}
          value={values.externalAi}
          onChange={(event) => setField("externalAi", event.target.value)}
          aria-invalid={errors.externalAi ? true : undefined}
          aria-describedby={describedBy("lp-external-ai", copy.externalAiHelp, errors.externalAi)}
        />
        <FieldMeta id="lp-external-ai" help={copy.externalAiHelp} error={errors.externalAi} />
      </div>

      <DocumentPicker
        attachments={intake.attachments}
        errors={intake.fileErrors}
        publicDemo={publicDemo}
        onAdd={intake.addFiles}
        onShare={intake.shareFile}
        onRemove={intake.removeFile}
      />

      <div className="lp-privacy-note" role="note">
        <strong>{labels.intake.privacyTitle}</strong>
        <p>{publicDemo ? labels.intake.privacyDemo : labels.intake.privacyApi}</p>
        <Link href={paths.policy("privacy")}>{labels.intake.privacyLink}</Link>
      </div>

      {publicDemo && (
        <div className="lp-field">
          <label className="lp-consent" htmlFor="lp-consent">
            <input
              id="lp-consent"
              type="checkbox"
              checked={intake.consent}
              onChange={(event) => intake.setConsent(event.target.checked)}
              aria-required="true"
              aria-invalid={errors.consent ? true : undefined}
              aria-describedby={describedBy("lp-consent", undefined, errors.consent)}
            />
            <span>{labels.intake.consent}</span>
          </label>
          <FieldMeta id="lp-consent" error={errors.consent} />
        </div>
      )}

      {messages.length > 0 && (
        <div className="lp-error-summary" role="alert" tabIndex={-1} ref={summaryRef}>
          {errors.sensitive && <p>{errors.sensitive}</p>}
          {messages.length > (errors.sensitive ? 1 : 0) && <p>{labels.intake.errorSummary}</p>}
        </div>
      )}
      {status === "error" && (
        <div className="lp-error-summary" role="alert" tabIndex={-1} ref={summaryRef}>
          <p>{labels.intake.submitFailed} {intake.error}</p>
        </div>
      )}

      <div className="lp-form-actions">
        <button type="submit" className="lp-button lp-button-primary" disabled={status === "submitting"}>
          {status === "submitting" ? labels.intake.submitting : <Text value={copy.submit} />}
        </button>
      </div>
    </form>
  );
}
