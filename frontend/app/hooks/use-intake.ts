"use client";
/**
 * Orchestrates the public intake: form values, documents, draft, validation,
 * submit state and the API-or-demo branch. Screens never call the API directly.
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createCase, hasLocalApi, setDemoRole, uploadCaseAttachment } from "../lib/api";
import type { UploadedAttachment } from "../lib/case-model";
import { sensitiveKinds } from "../lib/anonymisation";
import { addDemoCase, nextDemoCode } from "../lib/demo-store";
import {
  apiCaseToIntakeResult,
  demoIntakeResult,
  intakeTexts,
  intakeToCaseInput,
  toDemoCase,
  type FailedUpload,
  type IntakeFormValues,
  type IntakeResult,
} from "../lib/intake-mapper";
import { TEXT_LIMITS } from "../lib/limits";
import { brand, domain, topicById, unknownTopicId } from "../platform/site";
import { labels } from "../platform/labels";
import { plainText } from "../platform/text";

/** Mirrors the server's minimum (CaseCreate). */
export const MIN_SITUATION_CHARS = 20;

/** Mirrors the server's upload rules (services/storage.py), without .txt. */
export const MAX_FILES = 5;
export const MAX_FILE_MB = 10;
export const FILE_ACCEPT = ".pdf,.doc,.docx,.png,.jpg,.jpeg";

export type IntakeErrors = Record<string, string>;
export type IntakeStatus = "idle" | "submitting" | "done" | "error";

const DRAFT_KEY = `loper-intake-draft:${brand.id}:v1`;
const DRAFT_DELAY_MS = 400;

function emptyValues(topicId: string): IntakeFormValues {
  return { topicId, situation: "", question: "", externalAi: "", answers: {} };
}

function hasContent({ situation, question, externalAi, answers }: IntakeFormValues): boolean {
  return [situation, question, externalAi, ...Object.values(answers)].some((value) => value.trim().length > 0);
}

/** Draft of this brand; unknown topics and questions from an older pack are dropped. */
function readDraft(): IntakeFormValues | null {
  try {
    const draft = JSON.parse(window.localStorage.getItem(DRAFT_KEY) ?? "null");
    if (!draft || typeof draft !== "object") return null;
    const text = (value: unknown) => (typeof value === "string" ? value : "");
    const answers = Object.fromEntries(
      domain.intakeQuestions.flatMap(({ id }) => (text(draft.answers?.[id]) ? [[id, text(draft.answers[id])]] : [])),
    );
    const values: IntakeFormValues = {
      topicId: topicById(text(draft.topicId))?.id ?? unknownTopicId,
      situation: text(draft.situation),
      question: text(draft.question),
      externalAi: text(draft.externalAi),
      answers,
    };
    return hasContent(values) ? values : null;
  } catch {
    return null;
  }
}

/** Text only: documents are never stored. A blocked storage just means no draft. */
function writeDraft(values: IntakeFormValues | null) {
  try {
    if (values && hasContent(values)) window.localStorage.setItem(DRAFT_KEY, JSON.stringify(values));
    else window.localStorage.removeItem(DRAFT_KEY);
  } catch {
    // The form keeps working without a draft.
  }
}

export function validateIntake(values: IntakeFormValues): IntakeErrors {
  const errors: IntakeErrors = {};
  if (values.situation.trim().length < MIN_SITUATION_CHARS) {
    errors.situation = labels.intake.errorMinChars(MIN_SITUATION_CHARS);
  } else if (values.situation.trim().length > TEXT_LIMITS.situation) {
    errors.situation = labels.intake.errorMaxChars(TEXT_LIMITS.situation);
  }
  if (values.externalAi.trim().length > TEXT_LIMITS.externalAi) {
    errors.externalAi = labels.intake.errorMaxChars(TEXT_LIMITS.externalAi);
  }
  for (const question of domain.intakeQuestions) {
    if (question.required && !(values.answers[question.id] || "").trim()) {
      errors[question.id] = labels.intake.errorRequired;
    }
  }
  return errors;
}

/** Judged by extension, like the server: browsers do not always know the type of a .doc. */
function fileProblem(file: File): string | null {
  const extension = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
  if (!FILE_ACCEPT.split(",").includes(extension)) return labels.intake.documentType(file.name);
  if (file.size > MAX_FILE_MB * 1024 * 1024) return labels.intake.documentSize(file.name, MAX_FILE_MB);
  if (file.size === 0) return labels.intake.documentEmpty(file.name);
  return null;
}

async function uploadAll(caseId: string, attachments: UploadedAttachment[]): Promise<FailedUpload[]> {
  const failed: FailedUpload[] = [];
  for (const attachment of attachments) {
    if (!attachment.file) continue;
    try {
      await uploadCaseAttachment(caseId, attachment.file, Boolean(attachment.sharedWithExpert));
    } catch (caught) {
      failed.push({ attachment, reason: caught instanceof Error ? caught.message : "" });
    }
  }
  return failed;
}

const noSubscription = () => () => {};

export function useIntake(initialTopicId?: string | null) {
  const requestedTopic = topicById(initialTopicId)?.id;
  // The API is only detectable in the browser; the first render assumes the stricter public demo.
  const publicDemo = useSyncExternalStore(noSubscription, () => !hasLocalApi(), () => true);
  const [values, setValues] = useState<IntakeFormValues>(() => emptyValues(requestedTopic ?? unknownTopicId));
  const [errors, setErrors] = useState<IntakeErrors>({});
  const [attachments, setAttachments] = useState<UploadedAttachment[]>([]);
  const [fileErrors, setFileErrors] = useState<string[]>([]);
  const [consent, setConsentState] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const [status, setStatus] = useState<IntakeStatus>("idle");
  const [result, setResult] = useState<IntakeResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  // Only what the visitor changed is written back, never the untouched first render.
  const touched = useRef(false);
  const busy = useRef(false);

  useEffect(() => {
    const draft = readDraft();
    if (!draft || touched.current) return;
    // A topic chosen on the previous page wins over the topic of the draft.
    setValues({ ...draft, topicId: requestedTopic ?? draft.topicId });
    setDraftRestored(true);
  }, [requestedTopic]);

  useEffect(() => {
    if (!touched.current || status === "done") return;
    const timer = window.setTimeout(() => {
      if (touched.current) writeDraft(values);
    }, DRAFT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [values, status]);

  const change = useCallback((update: (current: IntakeFormValues) => IntakeFormValues) => {
    touched.current = true;
    setValues(update);
  }, []);

  const clearError = (key: string) =>
    setErrors((current) => {
      if (!(key in current) && !("sensitive" in current)) return current;
      const { [key]: _fixed, sensitive: _checkedAgainOnSubmit, ...rest } = current;
      return rest;
    });

  const setField = <K extends keyof IntakeFormValues>(key: K, value: IntakeFormValues[K]) => {
    change((current) => ({ ...current, [key]: value }));
    clearError(key);
  };
  const setAnswer = (id: string, value: string) => {
    change((current) => ({ ...current, answers: { ...current.answers, [id]: value } }));
    clearError(id);
  };
  const setConsent = (value: boolean) => {
    setConsentState(value);
    clearError("consent");
  };

  const addFiles = (files: Iterable<File>) => {
    const problems: string[] = [];
    const next = [...attachments];
    for (const file of files) {
      const id = `${file.name}-${file.size}-${file.lastModified}`;
      if (next.some((item) => item.id === id)) continue;
      const problem = fileProblem(file);
      if (problem) problems.push(problem);
      else if (next.length < MAX_FILES) next.push({ id, name: file.name, size: file.size, type: file.type, file });
      else if (!problems.includes(labels.intake.documentCount(MAX_FILES))) {
        problems.push(labels.intake.documentCount(MAX_FILES));
      }
    }
    setAttachments(next);
    setFileErrors(problems);
    clearError("files");
  };
  const shareFile = (id: string, sharedWithExpert: boolean) =>
    setAttachments((current) => current.map((item) => (item.id === id ? { ...item, sharedWithExpert } : item)));
  const removeFile = (id: string) => {
    setAttachments((current) => current.filter((item) => item.id !== id));
    setFileErrors([]);
    clearError("files");
  };

  const fillExample = () => {
    const example = domain.demo;
    change((current) => ({
      ...current,
      topicId: topicById(example.exampleTopic)?.id || current.topicId,
      situation: plainText(example.exampleSituation),
      question: plainText(example.exampleQuestion),
      answers: { ...current.answers, ...(example.exampleAnswers || {}) },
    }));
    setErrors({});
  };

  /** Resolves to true when the question was accepted. */
  const submit = async (): Promise<boolean> => {
    if (busy.current) return false;
    const demoMode = !hasLocalApi();
    const nextErrors = validateIntake(values);
    if (demoMode) {
      if (!consent) nextErrors.consent = labels.intake.consentRequired;
      const kinds = sensitiveKinds(intakeTexts(values, attachments));
      if (kinds.length > 0) nextErrors.sensitive = labels.intake.sensitiveFound(kinds);
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return false;

    busy.current = true;
    setStatus("submitting");
    setError(null);
    try {
      let next: IntakeResult;
      if (demoMode) {
        const code = nextDemoCode();
        const item = toDemoCase(values, attachments, code);
        addDemoCase(item);
        next = demoIntakeResult(item);
      } else {
        // The workspace may have left another demo role active; only a customer asks a question.
        setDemoRole("customer");
        const created = await createCase(intakeToCaseInput(values));
        // From here the question exists: a failed upload is reported, never thrown,
        // so the visitor cannot submit the same question twice.
        next = { ...apiCaseToIntakeResult(created), failedUploads: await uploadAll(created.id, attachments) };
      }
      writeDraft(null);
      touched.current = false;
      setResult(next);
      setStatus("done");
      return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "");
      setStatus("error");
      return false;
    } finally {
      busy.current = false;
    }
  };

  /** Sends only the missing documents again, to the question that already exists. */
  const retryUploads = async () => {
    if (busy.current || !result?.caseId || result.failedUploads.length === 0) return;
    busy.current = true;
    setRetrying(true);
    const failedUploads = await uploadAll(result.caseId, result.failedUploads.map(({ attachment }) => attachment));
    setResult({ ...result, failedUploads });
    setRetrying(false);
    busy.current = false;
  };

  /** Empty form; also removes the stored draft. */
  const reset = useCallback(() => {
    writeDraft(null);
    touched.current = false;
    setValues(emptyValues(unknownTopicId));
    setErrors({});
    setAttachments([]);
    setFileErrors([]);
    setConsentState(false);
    setDraftRestored(false);
    setResult(null);
    setError(null);
    setStatus("idle");
  }, []);

  return {
    values, setField, setAnswer, errors, fillExample,
    attachments, addFiles, shareFile, removeFile, fileErrors,
    publicDemo, consent, setConsent,
    draftRestored, hasDraft: hasContent(values),
    status, result, error, submit, reset,
    retrying, retryUploads,
  };
}
