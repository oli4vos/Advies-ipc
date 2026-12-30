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
import { apiCaseToItem } from "../lib/case-mapper";
import type { CaseItem, Role } from "../lib/case-model";
import { demoTransitions } from "../lib/demo-cases";
import { loadDemoCases, resetDemoCases, saveDemoCases } from "../lib/demo-store";
import { workspaceLabels } from "../platform/workspace-labels";

const { notices } = workspaceLabels;

type WorkspaceOptions = { role: Role; onNotice: (message: string) => void };

/** One user intent, described for both modes. */
type Intent = {
  demo: (item: CaseItem) => CaseItem;
  api: (backendId: string) => Promise<unknown>;
  notice: string | ((result: unknown) => string);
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
  // Answers that arrive after a role switch belong to the previous role.
  const activeRole = useRef(role);

  const reload = useCallback(async () => {
    setDemoRole(role);
    try {
      const items = await (role === "advisor" ? listJobboardDetails() : listCaseDetails());
      if (activeRole.current === role) setCases(items.map((item) => apiCaseToItem(item, role)));
    } catch (error) {
      if (activeRole.current === role) onNotice(messageOf(error, notices.loadFailed));
    } finally {
      if (activeRole.current === role) setReady(true);
    }
  }, [onNotice, role]);

  useEffect(() => setApiMode(hasLocalApi()), []);

  useEffect(() => {
    activeRole.current = role;
    if (apiMode === null) return;
    if (apiMode) {
      setCases([]);
      setReady(false);
      void reload();
    } else {
      setCases(loadDemoCases());
      setReady(true);
    }
  }, [apiMode, reload, role]);

  const run = useCallback(
    async (code: string, intent: Intent): Promise<boolean> => {
      const announce = (result: unknown) =>
        onNotice(typeof intent.notice === "function" ? intent.notice(result) : intent.notice);

      if (!apiMode) {
        // Read the store again: the intake or another tab may have added a case.
        const next = loadDemoCases().map((item) => (item.id === code ? intent.demo(item) : item));
        setCases(saveDemoCases(next));
        announce(undefined);
        return true;
      }

      const backendId = cases.find((item) => item.id === code)?.backendId;
      if (!backendId) return false;
      try {
        const result = await intent.api(backendId);
        const fresh = await (role === "advisor" ? getJobboardCase(backendId) : getCase(backendId));
        if (activeRole.current === role) {
          const mapped = apiCaseToItem(fresh, role);
          setCases((items) => items.map((item) => (item.id === code ? mapped : item)));
        }
        announce(result);
        return true;
      } catch (error) {
        onNotice(messageOf(error, notices.saveFailed));
        return false;
      }
    },
    [apiMode, cases, onNotice, role],
  );

  const actions = useMemo(
    () => ({
      confirmStructure: (code: string, text: string) =>
        run(code, {
          demo: (item) => demoTransitions.confirmStructure(item, text),
          api: (id) => confirmCaseStructure(id, true, text),
          notice: notices.structureConfirmed,
        }),
      publish: (code: string) =>
        run(code, { demo: demoTransitions.publish, api: publishCase, notice: notices.published }),
      claim: (code: string, message: string) =>
        run(code, {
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
        onNotice(messageOf(error, notices.downloadFailed));
      }
    },
    [cases, onNotice],
  );

  /** Demo: back to the seed. API: read the records again; nothing is deleted. */
  const reset = useCallback(() => {
    if (apiMode) {
      void reload();
      onNotice(notices.apiReload);
    } else {
      setCases(resetDemoCases());
      onNotice(notices.demoReset);
    }
  }, [apiMode, onNotice, reload]);

  return { cases, ready, actions, downloadAttachment, reset };
}

export type CaseActions = ReturnType<typeof useCaseWorkspace>["actions"];
