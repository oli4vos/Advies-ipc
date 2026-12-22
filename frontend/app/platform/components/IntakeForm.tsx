"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useIntake, type IntakeErrors } from "../../hooks/use-intake";
import type { IntakeFormValues } from "../../lib/intake-mapper";
import { brand, domain, topicById, topics, unknownTopicId } from "../site";
import type { IntakeQuestion } from "../types";
import { labels } from "../labels";
import { Text, plainText } from "../text";
import { IntakeResultView } from "./IntakeResult";

function emptyValues(topicId: string): IntakeFormValues {
  return { topicId, situation: "", question: "", externalAi: "", answers: {} };
}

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
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, question.help, error)}
      />
      <FieldMeta id={id} help={question.help} error={error} />
    </div>
  );
}

/** Generic intake: topics, situation, question, domain intake questions, external AI answer. */
export function IntakeForm({ initialTopicId }: { initialTopicId?: string | null }) {
  const copy = brand.copy.intake;
  const startTopic = topicById(initialTopicId)?.id || unknownTopicId;
  const [values, setValues] = useState<IntakeFormValues>(() => emptyValues(startTopic));
  const [errors, setErrors] = useState<IntakeErrors>({});
  const { status, result, error, submit, reset } = useIntake();
  const resultRef = useRef<HTMLDivElement>(null);
  const summaryRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (status === "done") resultRef.current?.querySelector<HTMLElement>("#lp-result-title")?.focus();
  }, [status]);

  const set = <K extends keyof IntakeFormValues>(key: K, value: IntakeFormValues[K]) =>
    setValues((current) => ({ ...current, [key]: value }));
  const setAnswer = (id: string, value: string) =>
    setValues((current) => ({ ...current, answers: { ...current.answers, [id]: value } }));

  const fillExample = () => {
    const example = domain.demo;
    setValues((current) => ({
      ...current,
      topicId: topicById(example.exampleTopic)?.id || current.topicId,
      situation: plainText(example.exampleSituation),
      question: plainText(example.exampleQuestion),
      answers: { ...current.answers, ...(example.exampleAnswers || {}) },
    }));
    setErrors({});
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const nextErrors = await submit(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) summaryRef.current?.focus();
  };

  const onReset = () => {
    reset();
    setValues(emptyValues(unknownTopicId));
    setErrors({});
  };

  if (status === "done" && result) {
    return (
      <div ref={resultRef}>
        <IntakeResultView result={result} onReset={onReset} />
      </div>
    );
  }

  const selectedTopic = topicById(values.topicId);
  const hasErrors = Object.keys(errors).length > 0;

  return (
    <form className="lp-form" onSubmit={onSubmit} noValidate>
      {hasErrors && (
        <p className="lp-error-summary" role="alert" tabIndex={-1} ref={summaryRef}>
          {labels.intake.errorSummary}
        </p>
      )}

      <ChoiceGroup
        name="topic"
        legend={copy.topicLabel}
        options={topics.map((topic) => ({ value: topic.id, label: topic.label }))}
        value={values.topicId}
        onChange={(topicId) => set("topicId", topicId)}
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
        <textarea
          id="lp-situation"
          rows={7}
          value={values.situation}
          onChange={(event) => set("situation", event.target.value)}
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
          value={values.question}
          placeholder={plainText(domain.orientation.defaultQuestion)}
          onChange={(event) => set("question", event.target.value)}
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
        <textarea
          id="lp-external-ai"
          rows={4}
          value={values.externalAi}
          onChange={(event) => set("externalAi", event.target.value)}
          aria-describedby="lp-external-ai-help"
        />
        <FieldMeta id="lp-external-ai" help={copy.externalAiHelp} />
      </div>

      {status === "error" && error && (
        <p className="lp-error-summary" role="alert">
          {labels.intake.submitFailed} {error}
        </p>
      )}

      <div className="lp-form-actions">
        <button type="button" className="lp-button lp-button-secondary" onClick={fillExample}>
          <Text value={copy.example} />
        </button>
        <button type="submit" className="lp-button lp-button-primary" disabled={status === "submitting"}>
          {status === "submitting" ? labels.intake.submitting : <Text value={copy.submit} />}
        </button>
      </div>
    </form>
  );
}
