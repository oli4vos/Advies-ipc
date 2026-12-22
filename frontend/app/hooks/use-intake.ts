"use client";
/**
 * Orchestrates the public intake: validation, submit state and the
 * API-or-demo branch. Screens never call the API directly.
 */
import { useCallback, useState } from "react";
import { createCase, hasLocalApi } from "../lib/api";
import {
  apiCaseToIntakeResult,
  demoIntakeResult,
  intakeToCaseInput,
  type IntakeFormValues,
  type IntakeResult,
} from "../lib/intake-mapper";
import { domain } from "../platform/site";
import { labels } from "../platform/labels";

/** Mirrors the server's minimum description length (CaseCreate.description). */
export const MIN_SITUATION_CHARS = 20;

export type IntakeErrors = Record<string, string>;
export type IntakeStatus = "idle" | "submitting" | "done" | "error";

export function validateIntake(values: IntakeFormValues): IntakeErrors {
  const errors: IntakeErrors = {};
  if (values.situation.trim().length < MIN_SITUATION_CHARS) {
    errors.situation = labels.intake.errorMinChars(MIN_SITUATION_CHARS);
  }
  for (const question of domain.intakeQuestions) {
    if (question.required && !(values.answers[question.id] || "").trim()) {
      errors[question.id] = labels.intake.errorRequired;
    }
  }
  return errors;
}

export function useIntake() {
  const [status, setStatus] = useState<IntakeStatus>("idle");
  const [result, setResult] = useState<IntakeResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = useCallback(async (values: IntakeFormValues): Promise<IntakeErrors> => {
    const errors = validateIntake(values);
    if (Object.keys(errors).length > 0) return errors;

    setStatus("submitting");
    setError(null);
    try {
      const next = hasLocalApi()
        ? apiCaseToIntakeResult(await createCase(intakeToCaseInput(values)))
        : demoIntakeResult(values.topicId);
      setResult(next);
      setStatus("done");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.intake.submitFailed);
      setStatus("error");
    }
    return {};
  }, []);

  const reset = useCallback(() => {
    setResult(null);
    setError(null);
    setStatus("idle");
  }, []);

  return { status, result, error, submit, reset };
}
