/** Case status wording per role: labels, next step and decision copy. */
import type { CaseItem, Role, Status } from "../lib/case-model";

export const customerStatusGroups: Array<{ key: string; label: string; statuses: Status[] }> = [
  { key: "draft", label: "Concept", statuses: ["PENDING_REVIEW"] },
  { key: "waiting", label: "Wacht op adviseur", statuses: ["PUBLISHED"] },
  { key: "found", label: "Adviseur gevonden", statuses: ["CLAIMED"] },
  { key: "payment", label: "Betaling nodig", statuses: ["AWAITING_PAYMENT", "AWAITING_INFORMATION_PAYMENT"] },
  { key: "review", label: "In behandeling", statuses: ["PAID", "IN_REVIEW", "NEEDS_INFORMATION"] },
  { key: "answered", label: "Antwoord beschikbaar", statuses: ["DELIVERED"] },
];

export function customerStatusLabel(status: Status) {
  return (
    customerStatusGroups.find((group) => group.statuses.includes(status))?.label ||
    status.replaceAll("_", " ")
  );
}

export const statusText: Record<Status, string> = {
  PENDING_REVIEW: "Wacht op controle",
  PUBLISHED: "Beschikbaar voor adviseurs",
  CLAIMED: "Adviseur heeft interesse",
  AWAITING_PAYMENT: "Wacht op betaling",
  AWAITING_INFORMATION_PAYMENT: "Wacht op betaling van toeslag",
  PAID: "Betaald",
  IN_REVIEW: "In behandeling",
  NEEDS_INFORMATION: "Aanvullende informatie nodig",
  ANSWER_SUBMITTED: "Antwoord ingediend",
  DELIVERED: "Antwoord beschikbaar",
  REFERRED: "Doorverwezen",
};

export function nextStepForCase(item: CaseItem) {
  switch (item.status) {
    case "PENDING_REVIEW":
      return "Controleer de anonimisering en wacht op publicatie.";
    case "PUBLISHED":
      return "Een passende adviseur kan interesse in deze casus tonen.";
    case "CLAIMED":
      return "Bekijk de geïnteresseerde adviseur en maak een keuze.";
    case "AWAITING_PAYMENT":
      return "Voer de demobetaling uit om de beoordeling te starten.";
    case "NEEDS_INFORMATION":
      return "Beantwoord de noodzakelijke vraag van de adviseur.";
    case "AWAITING_INFORMATION_PAYMENT":
      return "Bevestig de noodzakelijke toeslag en voer de demobetaling uit.";
    case "PAID":
    case "IN_REVIEW":
      return "De adviseur controleert de analyse en bronnen.";
    case "DELIVERED":
      return "Uw gecontroleerde antwoord staat klaar.";
    default:
      return "De casus wordt verwerkt.";
  }
}

export type CaseDecision = {
  label: string;
  title: string;
  description: string;
  action?: "specialist" | "pay" | "information" | "answer";
};

export function caseDecision(item: CaseItem, role: Role): CaseDecision {
  if (role === "advisor") {
    if (item.status === "PUBLISHED") {
      return {
        label: "Beslismoment",
        title: "Past deze opdracht bij uw expertise?",
        description: `Beoordeel de kern in ${item.minutes}. De vergoeding is €${item.fee} en er zijn ${item.missing} ontbrekende feiten.`,
      };
    }
    if (item.status === "PAID" || item.status === "IN_REVIEW") {
      return {
        label: "Uw volgende stap",
        title: "Controleer het concept en leg uw oordeel vast.",
        description: "De klant heeft betaald. Controleer feiten, bronnen en onzekerheden voordat u het definitieve antwoord indient.",
      };
    }
    if (item.status === "CLAIMED") {
      return {
        label: "Wacht op klantkeuze",
        title: "Uw interesse is gedeeld met de klant.",
        description: "De klant vergelijkt hoe goed de specialisten bij de vraag passen en kiest wie de opdracht krijgt. U hoeft nu niets te doen.",
      };
    }
    if (item.status === "AWAITING_PAYMENT" || item.status === "AWAITING_INFORMATION_PAYMENT") {
      return {
        label: "Wacht op betaling",
        title: "De klant heeft u gekozen.",
        description: "Begin pas met de inhoudelijke controle nadat de betaling is bevestigd. De opdracht verschijnt daarna in uw beoordelingsomgeving.",
      };
    }
    if (item.status === "DELIVERED") {
      return {
        label: "Opdracht afgerond",
        title: "Het gecontroleerde antwoord is afgeleverd.",
        description: "De inhoudelijke beoordeling, broncontrole en het definitieve antwoord blijven beschikbaar in het dossier.",
      };
    }
    return {
      label: "Opdrachtstatus",
      title: "Bekijk de actuele status en het dossier.",
      description: "De statusgeschiedenis laat zien welke stap is afgerond en wie nu aan zet is.",
    };
  }

  if (role === "admin") {
    return {
      label: "Platformcontrole",
      title: "Controleer privacy, noodzakelijkheid en publicatiestatus.",
      description: "Leg iedere statuswijziging vast en publiceer alleen informatie die een adviseur echt nodig heeft.",
    };
  }

  switch (item.status) {
    case "PENDING_REVIEW":
      return {
        label: "Eerste beoordeling wordt gecontroleerd",
        title: "U hoeft nu niets te doen.",
        description: "Wij controleren de structuur en anonimisering voordat een adviseur uw vraag kan zien.",
      };
    case "PUBLISHED":
      return {
        label: "Specialist wordt gezocht",
        title: "Uw geanonimiseerde vraag staat klaar.",
        description: "Alleen de noodzakelijke feiten zijn zichtbaar. Een passende specialist kan nu interesse tonen.",
      };
    case "CLAIMED":
      return {
        label: "Actie van u nodig",
        title: "Er is een passende specialist beschikbaar.",
        description: "Bekijk waarom deze specialist past en kies pas daarna of u de betaalde controle wilt starten.",
        action: "specialist",
      };
    case "AWAITING_PAYMENT":
    case "AWAITING_INFORMATION_PAYMENT":
      return {
        label: "Uw akkoord is nodig",
        title: `Start de controle voor €${item.fee} excl. btw.`,
        description: "Dit is de vaste demoprijs voor de getoonde afbakening. De specialist begint pas na uw betaling.",
        action: "pay",
      };
    case "NEEDS_INFORMATION":
      return {
        label: "Actie van u nodig",
        title: "De specialist mist één noodzakelijk feit.",
        description: "Beantwoord alleen de gerichte vraag. Eventueel meerwerk wordt eerst door het platform en daarna door u goedgekeurd.",
        action: "information",
      };
    case "PAID":
    case "IN_REVIEW":
      return {
        label: "Controle loopt",
        title: "De specialist beoordeelt uw vraag.",
        description: "Feiten, bronnen en het AI-concept worden nu inhoudelijk gecontroleerd. U hoeft niets te doen.",
      };
    case "DELIVERED":
      return {
        label: "Antwoord beschikbaar",
        title: "Uw gecontroleerde antwoord staat klaar.",
        description: "Lees eerst het korte antwoord en daarna de onderbouwing, onzekerheden en concrete vervolgstappen.",
        action: "answer",
      };
    default:
      return {
        label: "Huidige stap",
        title: nextStepForCase(item),
        description: "Bekijk hieronder wat al is afgerond en welke informatie bij deze stap hoort.",
      };
  }
}
