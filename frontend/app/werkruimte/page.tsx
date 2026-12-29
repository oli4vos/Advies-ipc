"use client";
import "../ux-extra.css";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { brand } from "../platform/site";
import { plainText } from "../platform/text";
import {
  ApiCase,
  acceptInformationFee,
  answerInformation,
  claimCase,
  createCase,
  decideInformationRequest,
  payCase,
  requestInformation,
  ReviewInput,
  selectClaim,
  submitReview,
  uploadCaseAttachment,
  downloadCaseAttachment,
} from "../lib/api";
import { anonymiseText } from "../lib/anonymisation";
import { useCaseWorkspace } from "../hooks/use-case-workspace";
import { apiCaseToItem } from "../lib/case-mapper";
import type {
  CaseItem,
  Role,
  Status,
  UploadedAttachment,
} from "../lib/case-model";
import { BusinessCase } from "../investeerders/BusinessCase";
import { Admin } from "./Admin";
import { CaseDetail } from "./CaseDetail";
import { CustomerDashboard } from "./CustomerDashboard";
import { DemoFlow } from "./DemoFlow";
import { casesSeed } from "./demo-cases";
import { HomeView } from "./HomeView";
import { Intake } from "./Intake";
import { Jobboard } from "./Jobboard";
import { Icon } from "./parts";
import { PolicyPage } from "./PolicyPage";
import { Review } from "./Review";
import { StructuredCase } from "./StructuredCase";

const DEMO_STORAGE_KEY = "fiscale-lijn-demo-state-v1";
const DEMO_DRAFT_KEY = "fiscale-lijn-intake-draft-v1";

export default function Home() {
  const [role, setRole] = useState<Role>("customer"),
    [view, setView] = useState("dashboard"),
    [selectedId, setSelectedId] = useState("LH-1042"),
    [filter, setFilter] = useState("Alle specialisaties"),
    [notice, setNotice] = useState(""),
    [storageReady, setStorageReady] = useState(false),
    [draftReady, setDraftReady] = useState(false),
    [form, setForm] = useState({
      title: "",
      description: "",
      question: "",
      category: "Weet ik niet",
      year: "2025",
      clientType: "Eenmanszaak",
      externalAi: "",
    });
  const {
    cases,
    setCases,
    serverAuthoritative,
    reload,
    saveCase,
    refreshCase,
    persistStructure,
    persistPublication,
  } = useCaseWorkspace({
    role,
    fallbackCases: casesSeed,
    onNotice: setNotice,
  });
  useEffect(() => {
    if (serverAuthoritative) {
      setStorageReady(true);
      return;
    }

    try {
      const stored = window.localStorage.getItem(DEMO_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as CaseItem[];
        if (Array.isArray(parsed) && parsed.length > 0) setCases(parsed);
      }
    } catch {
      setNotice("De demo-opslag kon niet worden geladen; de standaardcasussen zijn actief.");
    } finally {
      setStorageReady(true);
    }
  }, [serverAuthoritative]);
  useEffect(() => {
    if (!storageReady || serverAuthoritative) return;
    window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(cases));
  }, [cases, serverAuthoritative, storageReady]);
  useEffect(() => {
    try {
      const storedDraft = window.localStorage.getItem(DEMO_DRAFT_KEY);
      if (storedDraft) {
        const parsedDraft = JSON.parse(storedDraft);
        if (parsedDraft && typeof parsedDraft === "object") {
          setForm((current) => ({ ...current, ...parsedDraft }));
        }
      }
    } catch {
      setNotice("Uw opgeslagen conceptvraag kon niet worden hersteld.");
    } finally {
      setDraftReady(true);
    }
  }, []);
  useEffect(() => {
    if (!draftReady) return;
    const hasDraft = Object.values(form).some((value) => value.trim().length > 0);
    if (hasDraft) {
      window.localStorage.setItem(DEMO_DRAFT_KEY, JSON.stringify(form));
    } else {
      window.localStorage.removeItem(DEMO_DRAFT_KEY);
    }
  }, [draftReady, form]);
  useEffect(() => {
    if (!serverAuthoritative || !storageReady) return;
    const requestedCode = new URLSearchParams(window.location.search).get("case");
    if (!requestedCode || !cases.some((item) => item.id === requestedCode)) return;
    setSelectedId(requestedCode);
    setView("case");
    window.history.replaceState({}, "", window.location.pathname);
  }, [cases, serverAuthoritative, storageReady]);
  const selected = cases.find((c) => c.id === selectedId) || cases[0],
    filtered = useMemo(
      () =>
        filter === "Alle specialisaties"
          ? cases
          : cases.filter((c) => c.category === filter),
      [cases, filter],
    );
  const downloadAttachment = async (attachmentId: string, filename: string) => {
    if (!selected?.backendId) return;
    try {
      const blob = await downloadCaseAttachment(selected.backendId, attachmentId);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Document kon niet worden gedownload.");
    }
  };
  const changeRole = (r: Role) => {
      setRole(r);
      if (serverAuthoritative) {
        setCases([]);
        void reload(r);
      }
      setView(r === "advisor" ? "jobboard" : r === "admin" ? "admin" : "dashboard");
    },
    resetDemo = () => {
      if (!serverAuthoritative) window.localStorage.removeItem(DEMO_STORAGE_KEY);
      window.localStorage.removeItem(DEMO_DRAFT_KEY);
      if (serverAuthoritative) {
        setCases([]);
        void reload("customer");
      } else {
        setCases(casesSeed);
      }
      setSelectedId("LH-1042");
      setRole("customer");
      setFilter("Alle specialisaties");
      setView("dashboard");
      setNotice(
        serverAuthoritative
          ? "Lokale backend opnieuw geladen; bestaande casussen zijn niet verwijderd."
          : "Demo teruggezet naar de startsituatie.",
      );
    },
    open = (id: string) => {
      setSelectedId(id);
      setView("case");
    },
    update = async (
      id: string,
      status: Status,
      msg: string,
      anonymizedText?: string,
    ) => {
      const current = cases.find((item) => item.id === id);
      if (
        current?.backendId &&
        (status === "PUBLISHED" || msg.startsWith("Structuur bevestigd"))
      ) {
        if (status === "PUBLISHED") {
          await persistPublication(id);
        } else {
          await persistStructure(
            id,
            anonymizedText || current.anonymizedDescription || "",
          );
        }
        return;
      }
      setCases((items) =>
        items.map((item) =>
          item.id === id
            ? {
                ...item,
                status,
                anonymizedDescription: anonymizedText || item.anonymizedDescription,
                history: [{ label: msg, date: "Zojuist" }, ...item.history],
              }
            : item,
        ),
      );
      setNotice(msg);
    },
    claim = async (id: string, message = "Ik kan deze casus binnen één werkdag beoordelen en de broncontrole uitvoeren.") => {
      const current = cases.find((item) => item.id === id);
      if (!current) return;
      if (!current.backendId) {
        const demoClaim: ApiCase["claims"][number] = {
          id: `demo-claim-${id}`,
          expert_id: "demo-advisor",
          expert_name: "Mara van Dijk",
          expert_specialisation: "Loonheffingen-specialist",
          expert_rating: 4.8,
          status: "PENDING_CUSTOMER",
          match_score: current.match || 86,
          message,
          created_at: new Date().toISOString(),
          selected_at: null,
        };
        setCases((items) =>
          items.map((item) =>
            item.id === id
              ? {
                  ...item,
                  claims: [...(item.claims || []), demoClaim],
                  status: "CLAIMED",
                  history: [
                    { label: "Adviseur heeft interesse getoond", date: "Zojuist" },
                    ...item.history,
                  ],
                }
              : item,
          ),
        );
        setNotice("Interesse geregistreerd. De klant kan adviseurs vergelijken.");
        return;
      }
      try {
        const result = await claimCase(
          current.backendId,
          message,
        );
        setCases((items) =>
          items.map((item) =>
            item.id === id
              ? {
                  ...item,
                  claims: [...(item.claims || []), result],
                  status: "CLAIMED",
                }
              : item,
          ),
        );
        setNotice(
          "Interesse geregistreerd. De klant kan adviseurs vergelijken.",
        );
      } catch (error) {
        setNotice(
          error instanceof Error
            ? error.message
            : "Interesse kon niet worden geregistreerd.",
        );
      }
    },
    choose = async (id: string, claimId: string) => {
      const current = cases.find((item) => item.id === id);
      if (!current?.backendId) {
        setCases((items) =>
          items.map((item) =>
            item.id === id
              ? {
                  ...item,
                  status: "AWAITING_PAYMENT",
                  claims: item.claims?.map((claim) =>
                    claim.id === claimId
                      ? { ...claim, status: "SELECTED", selected_at: new Date().toISOString() }
                      : { ...claim, status: "DECLINED" },
                  ),
                  history: [
                    { label: "Adviseur gekozen; betaling nodig", date: "Zojuist" },
                    ...item.history,
                  ],
                }
              : item,
          ),
        );
        setNotice("Adviseur gekozen. Het demo-betaalverzoek staat klaar.");
        return;
      }
      await saveCase(
        id,
        (backendId) => selectClaim(backendId, claimId),
        "Adviseur gekozen. Het demo-betaalverzoek staat klaar.",
      );
    },
    pay = async (id: string) => {
      const current = cases.find((item) => item.id === id);
      if (!current) return;
      if (!current.backendId) {
        const hasInformationPayment = current.status === "AWAITING_INFORMATION_PAYMENT";
        update(
          id,
          hasInformationPayment ? "IN_REVIEW" : "PAID",
          hasInformationPayment
            ? "Aanvullende demobetaling ontvangen. De adviseur kan verder met de beoordeling."
            : "Demobetaling ontvangen. De adviseur kan starten.",
        );
        return;
      }
      await saveCase(id, payCase, "Demobetaling ontvangen. De adviseur kan starten.");
    },
    reviewSubmit = async (id: string, input: ReviewInput) => {
      const current = cases.find((item) => item.id === id);
      if (!current?.backendId) {
        setCases((items) =>
          items.map((item) =>
            item.id === id
              ? {
                  ...item,
                  status: "DELIVERED",
                  finalAnswer: input.final_answer,
                  history: [
                    { label: "Gecontroleerd antwoord afgeleverd", date: "Zojuist" },
                    ...item.history,
                  ],
                }
              : item,
          ),
        );
        setNotice("Definitief gecontroleerd antwoord afgeleverd.");
        setView("case");
        return;
      }
      const saved = await saveCase(
        id,
        (backendId) => submitReview(backendId, input),
        "Definitief gecontroleerd antwoord afgeleverd.",
      );
      if (saved) setView("case");
    };
  const askInformation = (id: string, question: string) =>
    (() => {
      const current = cases.find((item) => item.id === id);
      if (!current?.backendId) {
        const request: ApiCase["information_requests"][number] = {
          id: `demo-information-${id}`,
          expert_id: "demo-advisor",
          expert_name: "Mara van Dijk",
          status: "PENDING_CUSTOMER",
          question,
          rationale: "Deze informatie is volgens de regels van de demo noodzakelijk om de fiscale conclusie verantwoord te kunnen controleren.",
          required_for_assessment: true,
          evaluation_origin: "RULE_ENGINE",
          evaluation_confidence: 91,
          proposed_fee_delta_cents: 3000,
          approved_fee_delta_cents: 3000,
          platform_decision_note: "Demo: noodzakelijke informatievraag automatisch goedgekeurd.",
          platform_decided_at: new Date().toISOString(),
          customer_answer: "",
          created_at: new Date().toISOString(),
          evaluated_at: new Date().toISOString(),
          answered_at: null,
          accepted_at: null,
        };
        setCases((items) =>
          items.map((item) =>
            item.id === id
              ? {
                  ...item,
                  status: "NEEDS_INFORMATION",
                  informationRequests: [...(item.informationRequests || []), request],
                  history: [
                    { label: "Aanvullende informatie nodig; toeslag beoordeeld", date: "Zojuist" },
                    ...item.history,
                  ],
                }
              : item,
          ),
        );
        setNotice("De aanvullende vraag is noodzakelijk verklaard. De klant kan antwoorden.");
        return;
      }
      void refreshCase(id, (backendId) => requestInformation(backendId, question));
    })();
  const answerInfo = (id: string, requestId: string, answer: string) =>
    (() => {
      const current = cases.find((item) => item.id === id);
      if (!current?.backendId) {
        setCases((items) =>
          items.map((item) =>
            item.id === id
              ? {
                  ...item,
                  informationRequests: item.informationRequests?.map((request) =>
                    request.id === requestId
                      ? { ...request, status: "ANSWERED", customer_answer: answer, answered_at: new Date().toISOString() }
                      : request,
                  ),
                  history: [{ label: "Aanvullende informatie ontvangen", date: "Zojuist" }, ...item.history],
                }
              : item,
          ),
        );
        setNotice("Informatie ontvangen. De klant kan de noodzakelijke toeslag bevestigen.");
        return;
      }
      void refreshCase(id, (backendId) => answerInformation(backendId, requestId, answer));
    })();
  const acceptFee = (id: string, requestId: string) =>
    (() => {
      const current = cases.find((item) => item.id === id);
      if (!current?.backendId) {
        setCases((items) =>
          items.map((item) =>
            item.id === id
              ? {
                  ...item,
                  status: "AWAITING_INFORMATION_PAYMENT",
                  informationRequests: item.informationRequests?.map((request) =>
                    request.id === requestId
                      ? { ...request, status: "ACCEPTED", accepted_at: new Date().toISOString() }
                      : request,
                  ),
                  history: [{ label: "Klant akkoord met noodzakelijke toeslag", date: "Zojuist" }, ...item.history],
                }
              : item,
          ),
        );
        setNotice("Toeslag bevestigd. De aanvullende demobetaling staat klaar.");
        return;
      }
      void refreshCase(id, (backendId) => acceptInformationFee(backendId, requestId));
    })();
  const decideInfo = (id: string, requestId: string, approve: boolean, feeDeltaCents = 0) =>
    refreshCase(id, (backendId) =>
      decideInformationRequest(backendId, requestId, approve, feeDeltaCents),
    );
  const submit = async (e: React.FormEvent, attachments: UploadedAttachment[] = []) => {
    e.preventDefault();
    if (serverAuthoritative) {
      try {
        const created = await createCase({
            title: form.title,
            description: form.description,
            question: form.question,
            category: form.category,
            tax_year: form.year,
            client_type: form.clientType,
            urgency: "Normaal",
            external_ai_answer: form.externalAi,
          });
        const uploadedAttachments: UploadedAttachment[] = [];
        for (const attachment of attachments) {
          if (!attachment.file) continue;
          const stored = await uploadCaseAttachment(created.id, attachment.file);
          uploadedAttachments.push({
            id: stored.id,
            remoteId: stored.id,
            name: stored.original_name,
            size: stored.size_bytes,
            type: stored.content_type,
          });
        }
        const saved = {
          ...apiCaseToItem(created),
          attachments: uploadedAttachments,
        };
        setCases((items) => [
          saved,
          ...items.filter((item) => item.id !== saved.id),
        ]);
        setSelectedId(saved.id);
        setView("structured");
        setNotice(
          "Casus veilig lokaal opgeslagen, geanonimiseerd en gestructureerd.",
        );
        setForm({
          title: "",
          description: "",
          question: "",
          category: "Weet ik niet",
          year: "2025",
          clientType: "Eenmanszaak",
          externalAi: "",
        });
        return;
      } catch (error) {
        setNotice(
          error instanceof Error
            ? error.message
            : "De lokale server is niet bereikbaar.",
        );
        return;
      }
    }
    const n: CaseItem = {
      id: `DEMO-${Math.floor(Math.random() * 800 + 100)}`,
      title: anonymiseText(form.title) || "Nieuwe belastingvraag",
      category: form.category,
      tags:
        form.category === "Btw"
          ? ["btw", "controle nodig"]
          : form.category === "Personeel & loon"
            ? ["loonheffingen", "controle nodig"]
            : ["mkb", "eerste beoordeling nodig"],
      summary: (form.description || "Nieuwe casus ter beoordeling.").slice(
        0,
        490,
      ),
      facts: [form.description || "Nog geen feiten bevestigd."],
      clientType: form.clientType,
      year: form.year,
      complexity: "Nog te bepalen",
      minutes: "Nog te bepalen",
      fee: 0,
      deadline: "Na eerste beoordeling",
      missing: 1,
      match: 0,
      status: "PENDING_REVIEW",
      customerQuestion: form.question || "Wat moet ik nu doen en wat is mijn risico?",
      anonymizedCustomerQuestion:
        anonymiseText(form.question) || "Wat moet ik nu doen en wat is mijn risico?",
      aiAnswer:
        "Er is nog geen fiscaal conceptantwoord opgesteld. Eerst moet de structuur door de klant worden bevestigd en door een adviseur worden beoordeeld.",
      externalAi: form.externalAi || undefined,
      anonymizedExternalAi: form.externalAi
        ? anonymiseText(form.externalAi)
        : undefined,
      attachments,
      originalDescription: form.description,
      anonymizedDescription: anonymiseText(form.description),
      source: "Nog te bepalen",
      sourceType: "Niet gecontroleerd",
      history: [{ label: "Casus ingediend", date: "Zojuist" }],
    };
    setCases((items) => [n, ...items]);
    setSelectedId(n.id);
    setView("structured");
    setNotice(
      "Demo-casus opgeslagen in deze browser. De status blijft na verversen bewaard.",
    );
    setForm({
      title: "",
      description: "",
      question: "",
      category: "Weet ik niet",
      year: "2025",
      clientType: "Eenmanszaak",
      externalAi: "",
    });
  };
  return (
    <main id="main-content">
      <div className="demo-guard">
        <Icon n="shield" />
        <div className="demo-guard-copy">
          <strong>Publieke demo</strong>
          <span>Gebruik alleen fictieve bedrijfs- en persoonsgegevens.</span>
        </div>
        <label className="demo-role-select">
          <span>Bekijk demo als</span>
          <select value={role} onChange={(e) => changeRole(e.target.value as Role)}>
            <option value="customer">MKB-klant</option>
            <option value="advisor">Adviseur</option>
            <option value="admin">Beheerder</option>
          </select>
        </label>
        <details className="demo-tools">
          <summary>Demo-instellingen</summary>
          <div className="demo-tools-panel">
            <span>Opslag in deze browser · geen beveiligde productieomgeving.</span>
            <button className="demo-reset" onClick={resetDemo}>
              Demo resetten
            </button>
          </div>
        </details>
      </div>
      <header className="topbar">
        <Link className="brand" href="/" aria-label={`${plainText(brand.name)} — naar de startpagina`}>
          <span className="brand-mark">{brand.logoMark}</span>
          <span>{plainText(brand.name)}</span>
          <small>{plainText(brand.tagline)}</small>
        </Link>
        <nav aria-label="Hoofdnavigatie">
          <button className={view === "home" ? "active" : ""} aria-current={view === "home" ? "page" : undefined} onClick={() => setView("home")}>{role === "customer" ? "Start" : "Overzicht"}</button>
          {role === "customer" && <button className={view === "dashboard" ? "active" : ""} aria-current={view === "dashboard" ? "page" : undefined} onClick={() => setView("dashboard")}>Mijn vragen</button>}
          {role === "customer" && <button className={view === "intake" || view === "structured" ? "active" : ""} aria-current={view === "intake" || view === "structured" ? "page" : undefined} onClick={() => setView("intake")}>Vraag voorleggen</button>}
          {role === "advisor" && <button className={view === "jobboard" || view === "case" || view === "review" ? "active" : ""} aria-current={view === "jobboard" ? "page" : undefined} onClick={() => setView("jobboard")}>Opdrachten</button>}
          {role === "admin" && <button className={view === "admin" ? "active" : ""} aria-current={view === "admin" ? "page" : undefined} onClick={() => setView("admin")}>Controle</button>}
        </nav>
        <button className="profile-shortcut" onClick={() => setView(role === "customer" ? "dashboard" : role === "advisor" ? "jobboard" : "admin")}>
          <span className="avatar">
            {role === "customer" ? "KD" : role === "advisor" ? "MV" : "BE"}
          </span>
          <span>{role === "customer" ? "Mijn omgeving" : role === "advisor" ? "Adviseur" : "Beheer"}</span>
        </button>
      </header>
      <DemoFlow role={role} view={view} onIntake={() => setView("intake")} onBoard={() => changeRole("advisor")} onAdmin={() => setView("admin")} />
      {notice && (
        <div className="notice">
          <Icon n="check" />
          {notice}
          <button onClick={() => setNotice("")}>Sluiten</button>
        </div>
      )}
      {view === "home" && (
        <HomeView
          onIntake={() => setView("intake")}
          onDashboard={() => setView("dashboard")}
          onAdvisor={() => changeRole("advisor")}
          onPolicy={(policy) => setView(policy)}
          open={open}
          cases={cases}
        />
      )}{" "}
      {view === "dashboard" && role === "customer" && (
        <CustomerDashboard
          cases={cases}
          open={open}
          onIntake={() => setView("intake")}
        />
      )}{" "}
      {view === "intake" && (
        <Intake
          form={form}
          setForm={setForm}
          publicDemo={!serverAuthoritative}
          onSubmit={submit}
          onCancel={() => setView("home")}
        />
      )}{" "}
      {view === "structured" && (
        <StructuredCase
          item={selected}
          confirm={(anonymizedText) => {
            update(
              selected.id,
              "PENDING_REVIEW",
              "Structuur bevestigd. Casus wacht op beheercontrole.",
              anonymizedText,
            );
            setView("case");
          }}
          edit={() => setView("intake")}
        />
      )}{" "}
      {view === "jobboard" && (
        <Jobboard
          cases={filtered}
          filter={filter}
          setFilter={setFilter}
          open={open}
        />
      )}{" "}
      {view === "case" && (
        <CaseDetail
          item={selected}
          role={role}
          downloadAttachment={downloadAttachment}
          back={() => setView(role === "advisor" ? "jobboard" : "home")}
          accept={(message) => claim(selected.id, message)}
          pay={() =>
            pay(selected.id)
          }
          choose={choose}
          askInformation={askInformation}
          answerInformation={answerInfo}
          acceptInformationFee={acceptFee}
          decideInformation={decideInfo}
          review={() => setView("review")}
        />
      )}{" "}
      {view === "review" && (
        <Review
          item={selected}
          back={() => setView("case")}
          submit={(input: ReviewInput) => reviewSubmit(selected.id, input)}
        />
      )}{" "}
      {view === "admin" && (
        <Admin
          cases={cases}
          open={open}
          publish={(id) =>
            update(id, "PUBLISHED", "Casus door beheerder gepubliceerd.")
          }
        />
      )}{" "}
      {view === "businesscase" && <BusinessCase />}
      {view === "privacy" && <PolicyPage type="privacy" onBack={() => setView("home")} />}
      {view === "terms" && <PolicyPage type="terms" onBack={() => setView("home")} />}
      {view === "quality" && <PolicyPage type="quality" onBack={() => setView("home")} />}
    </main>
  );
}
