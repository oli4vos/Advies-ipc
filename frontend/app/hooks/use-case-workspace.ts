import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  acceptInformationFee,
  answerInformation,
  claimCase,
  confirmCaseStructure,
  decideInformationRequest,
  downloadCaseAttachment,
  getCase,
  getJobboardCase,
  hasLocalApi,
  listCaseDetails,
  listJobboardDetails,
  payCase,
  publishCase,
  requestInformation,
  selectClaim,
  setDemoRole,
  submitReview,
  type ReviewInput,
} from "../lib/api";
import { sensitiveKinds } from "../lib/anonymisation";
import { apiCaseToItem, toStructureConfirmation } from "../lib/case-mapper";
import type { CaseItem, Role, SharedTexts } from "../lib/case-model";
import { demoTransitions, demoView } from "../lib/demo-cases";
import { loadDemoCases, resetDemoCases, saveDemoCases } from "../lib/demo-store";
import { labels } from "../platform/labels";
import { workspaceLabels } from "../platform/workspace-labels";

const { notices } = workspaceLabels;

type WorkspaceOptions = { role: Role; onNotice: (message: string, failed?: boolean) => void };

/** One user intent, described for both modes. */
type Intent = {
  demo: (item: CaseItem) => CaseItem;
  api: (backendId: string, item: CaseItem) => Promise<unknown>;
  /** Free text the user typed; the public demo refuses recognisable data in it. */
  texts?: string[];
  notice: string | ((result: unknown, changed: CaseItem) => string);
};

const messageOf = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);

/**
 * Central state boundary between the workspace screens and the case data.
 *
 * Screens emit intents; `run` is the only place that knows whether an intent
 * goes to the FastAPI server or to the static demo. In API mode the changed
 * case is always read back from the server, so its status is never guessed.
 */
export function useCaseWorkspace({ role, onNotice }: WorkspaceOptions) {
  // The API can only be detected in the browser: null until after hydration.
  const [apiMode, setApiMode] = useState<boolean | null>(null);
  const [cases, setCases] = useState<CaseItem[]>([]);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  /** Codes of the cases with an action under way. */
  const [pending, setPending] = useState<string[]>([]);
  const busy = useRef(new Set<string>());
  /** Counts successful actions, so a screen can react to each of them. */
  const [completed, setCompleted] = useState(0);
  // Answers that arrive after a role switch belong to the previous role.
  const activeRole = useRef(role);

  /** Resolves to true when the cases were loaded for the role that is still active. */
  const reload = useCallback(async (): Promise<boolean> => {
    setDemoRole(role);
    setReady(false);
    setLoadError(null);
    let failure: string | null = null;
    let items: CaseItem[] = [];
    try {
      const records = await (role === "advisor" ? listJobboardDetails() : listCaseDetails());
      items = records.map((item) => apiCaseToItem(item, role));
    } catch (error) {
      failure = messageOf(error, notices.loadFailed);
    }
    if (activeRole.current !== role) return false;
    setCases(items);
    setLoadError(failure);
    setReady(true);
    return failure === null;
  }, [role]);

  useEffect(() => setApiMode(hasLocalApi()), []);

  useEffect(() => {
    activeRole.current = role;
    if (apiMode === null) return;
    if (apiMode) {
      setCases([]);
      void reload();
    } else {
      setCases(loadDemoCases());
      setReady(true);
    }
  }, [apiMode, reload, role]);

  const runDemo = useCallback(
    (code: string, { demo, texts = [] }: Intent) => {
      const kinds = sensitiveKinds(texts);
      if (kinds.length > 0) throw new Error(labels.intake.sensitiveFound(kinds));
      // Read the store again: the intake or another tab may have added a case.
      const stored = loadDemoCases();
      const current = stored.find((item) => item.id === code);
      const changed = current && demo(current);
      if (!changed || changed === current) {
        setCases(stored);
        throw new Error(notices.notPossible);
      }
      setCases(saveDemoCases(stored.map((item) => (item.id === code ? changed : item))));
      return { result: undefined, changed };
    },
    [],
  );

  const runApi = useCallback(
    async (code: string, { api }: Intent) => {
      const item = cases.find(({ id }) => id === code);
      if (!item?.backendId) throw new Error(notices.saveFailed);
      const result = await api(item.backendId, item);
      const fresh = await (role === "advisor" ? getJobboardCase(item.backendId) : getCase(item.backendId));
      const changed = apiCaseToItem(fresh, role);
      if (activeRole.current === role) {
        setCases((items) => items.map((other) => (other.id === code ? changed : other)));
      }
      return { result, changed };
    },
    [cases, role],
  );

  /** Resolves to true when the action succeeded. A second intent for a busy case is ignored. */
  const run = useCallback(
    async (code: string, intent: Intent): Promise<boolean> => {
      if (busy.current.has(code)) return false;
      busy.current.add(code);
      setPending([...busy.current]);
      try {
        const { result, changed } = apiMode ? await runApi(code, intent) : runDemo(code, intent);
        onNotice(typeof intent.notice === "function" ? intent.notice(result, changed) : intent.notice);
        setCompleted((count) => count + 1);
        return true;
      } catch (error) {
        onNotice(messageOf(error, notices.saveFailed), true);
        return false;
      } finally {
        busy.current.delete(code);
        setPending([...busy.current]);
      }
    },
    [apiMode, onNotice, runApi, runDemo],
  );

  const actions = useMemo(
    () => ({
      confirmStructure: (code: string, shared: SharedTexts) =>
        run(code, {
          texts: [shared.text, shared.question, shared.externalAi, ...Object.values(shared.answers)],
          demo: (item) => demoTransitions.confirmStructure(item, shared),
          api: (id, item) => confirmCaseStructure(id, toStructureConfirmation(item, shared)),
          notice: (_result, { status }) =>
            status === "REFERRED" ? notices.structureReferred : notices.structureConfirmed,
        }),
      publish: (code: string) =>
        run(code, { demo: demoTransitions.publish, api: publishCase, notice: notices.published }),
      claim: (code: string, message: string) =>
        run(code, {
          texts: [message],
          demo: (item) => demoTransitions.claim(item, message),
          api: (id) => claimCase(id, message),
          notice: notices.claimed,
        }),
      choose: (code: string, claimId: string) =>
        run(code, {
          demo: (item) => demoTransitions.choose(item, claimId),
          api: (id) => selectClaim(id, claimId),
          notice: notices.chosen,
        }),
      pay: (code: string, surcharge: boolean) =>
        run(code, {
          demo: demoTransitions.pay,
          api: payCase,
          notice: surcharge ? notices.extraPaid : notices.paid,
        }),
      askInformation: (code: string, question: string) =>
        run(code, {
          texts: [question],
          demo: (item) => demoTransitions.askInformation(item, question),
          api: (id) => requestInformation(id, question),
          notice: (result) => {
            if (!result) return notices.informationAskedDemo;
            const { status } = result as Awaited<ReturnType<typeof requestInformation>>;
            return status === "DECLINED" ? notices.informationDeclined : notices.informationAsked;
          },
        }),
      answerInformation: (code: string, requestId: string, answer: string) =>
        run(code, {
          texts: [answer],
          demo: (item) => demoTransitions.answerInformation(item, requestId, answer),
          api: (id) => answerInformation(id, requestId, answer),
          notice: notices.informationAnswered,
        }),
      acceptFee: (code: string, requestId: string) =>
        run(code, {
          demo: (item) => demoTransitions.acceptFee(item, requestId),
          api: (id) => acceptInformationFee(id, requestId),
          notice: notices.feeAccepted,
        }),
      decideInformation: (code: string, requestId: string, approve: boolean, feeCents: number) =>
        run(code, {
          demo: (item) => demoTransitions.decideInformation(item, requestId, approve, feeCents),
          api: (id) => decideInformationRequest(id, requestId, approve, feeCents),
          notice: approve ? notices.informationApproved : notices.informationRejected,
        }),
      review: (code: string, input: ReviewInput) =>
        run(code, {
          texts: [...Object.values(input.answer_sections), input.notes],
          demo: (item) => demoTransitions.review(item, input),
          api: (id) => submitReview(id, input),
          notice: notices.delivered,
        }),
    }),
    [run],
  );

  const downloadAttachment = useCallback(
    async (code: string, attachmentId: string, filename: string) => {
      const backendId = cases.find((item) => item.id === code)?.backendId;
      if (!backendId) return;
      try {
        const url = URL.createObjectURL(await downloadCaseAttachment(backendId, attachmentId));
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        link.click();
        URL.revokeObjectURL(url);
      } catch (error) {
        onNotice(messageOf(error, notices.downloadFailed), true);
      }
    },
    [cases, onNotice],
  );

  /** Demo: back to the seed. API: read the records again; nothing is deleted. */
  const reset = useCallback(async () => {
    if (apiMode) {
      if (await reload()) onNotice(notices.apiReload);
    } else {
      setCases(resetDemoCases());
      onNotice(notices.demoReset);
    }
  }, [apiMode, onNotice, reload]);

  const visible = useMemo(() => (apiMode ? cases : cases.map((item) => demoView(item, role))), [apiMode, cases, role]);

  return {
    /** The public demo until the browser knows better. */
    mode: apiMode ? ("api" as const) : ("demo" as const),
    cases: visible,
    ready,
    loadError,
    retry: reload,
    pending,
    completed,
    actions,
    downloadAttachment,
    reset,
  };
}

export type CaseActions = ReturnType<typeof useCaseWorkspace>["actions"];
