import type { CaseItem } from "../lib/case-model";

export const casesSeed: CaseItem[] = [
  {
    id: "LH-1042",
    title: "Werkgever ontdekt dubbele loonheffingskorting bij medewerker",
    category: "Loonheffingen",
    tags: ["meerdere dienstbetrekkingen", "loonheffingskorting"],
    summary:
      "Een mkb-werkgever ontdekt dat een nieuwe medewerker mogelijk bij twee werkgevers loonheffingskorting laat toepassen. De loonadministratie wil weten welke actie nodig is.",
    facts: [
      "Medewerker heeft twee dienstbetrekkingen",
      "Beide werkgevers passen vermoedelijk de loonheffingskorting toe",
      "Belastingjaar 2025",
    ],
    clientType: "Werkgever",
    year: "2025",
    complexity: "Gemiddeld",
    minutes: "20–30 min",
    fee: 45,
    deadline: "binnen 48 uur",
    missing: 1,
    match: 86,
    status: "PUBLISHED",
    customerQuestion:
      "Wat moeten wij in onze loonadministratie aanpassen en wat moet de medewerker zelf doen?",
    aiAnswer:
      "De loonheffingskorting mag in beginsel bij één werkgever worden toegepast. Bij dubbele toepassing kan bij de aangifte moeten worden bijbetaald. Controleer de loonstroken en pas de korting bij één werkgever aan.",
    source: "Wet op de loonbelasting 1964, art. 23",
    sourceType: "Wet- en regelgeving",
    history: [
      { label: "Gepubliceerd in het opdrachtenoverzicht", date: "Vandaag · 09:42" },
      { label: "AI-analyse afgerond", date: "Vandaag · 09:41" },
    ],
  },
  {
    id: "LH-1038",
    title: "Auto van de zaak en bijtelling bij beperkt privégebruik",
    category: "Loonheffingen",
    tags: ["auto van de zaak", "bijtelling"],
    summary:
      "Een werknemer rijdt in een elektrische auto van de zaak en stelt minder dan 500 privékilometers te rijden. De rittenregistratie is niet volledig.",
    facts: [
      "Elektrische auto ter beschikking gesteld door werkgever",
      "Privégebruik onder 500 km wordt gesteld",
      "Rittenregistratie is niet volledig",
    ],
    clientType: "Werkgever",
    year: "2025",
    complexity: "Gemiddeld",
    minutes: "30–45 min",
    fee: 62,
    deadline: "binnen 3 dagen",
    missing: 2,
    match: 79,
    status: "PUBLISHED",
    customerQuestion:
      "Kan de bijtelling achterwege blijven en welke bewijsstukken zijn nodig?",
    aiAnswer:
      "Bij minder dan 500 privékilometers kan onder voorwaarden geen bijtelling gelden. Een sluitende rittenregistratie en passende verklaring zijn belangrijk.",
    source: "Handboek Loonheffingen 2025, hoofdstuk auto",
    sourceType: "Officiële uitvoeringsinformatie",
    history: [{ label: "Gepubliceerd in het opdrachtenoverzicht", date: "Gisteren · 16:10" }],
  },
  {
    id: "LH-1034",
    title: "Buitenlandse werknemer start zonder Nederlandse loonhistorie",
    category: "Loonheffingen",
    tags: ["buitenlandse werknemer", "30%-regeling"],
    summary:
      "Een werkgever neemt een werknemer uit België aan. Startdatum en mogelijke toepassing van de 30%-regeling roepen vragen op over de loonadministratie.",
    facts: [
      "Werknemer woont momenteel in België",
      "Dienstbetrekking start in september 2025",
      "Werkgever onderzoekt toepassing van de 30%-regeling",
    ],
    clientType: "Werkgever",
    year: "2025",
    complexity: "Hoog",
    minutes: "45–60 min",
    fee: 95,
    deadline: "binnen 5 dagen",
    missing: 3,
    match: 91,
    status: "CLAIMED",
    customerQuestion:
      "Welke stappen moeten wij zetten voor een correcte start in de loonadministratie?",
    aiAnswer:
      "Voor de loonadministratie zijn identiteit, woonplaats, startdatum en de voorwaarden voor de beoogde regeling relevant. De feitelijke afstand tot Nederland moet worden gecontroleerd.",
    source: "Uitvoeringsregeling loonbelasting 2011, relevante bepalingen",
    sourceType: "Wet- en regelgeving",
    history: [
      {
        label: "Opdracht geaccepteerd door adviseur",
        date: "Gisteren · 14:23",
      },
      { label: "Gepubliceerd in het opdrachtenoverzicht", date: "Gisteren · 11:08" },
    ],
  },
  {
    id: "BTW-1019",
    title: "Btw bij combinatie van advies en digitale diensten",
    category: "Btw",
    tags: ["gemengde prestaties", "digitale diensten"],
    summary:
      "Een kleine onderneming verkoopt een adviestraject inclusief toegang tot een online leeromgeving. Er is onduidelijkheid over één of meerdere btw-behandelingen.",
    facts: [
      "Adviestraject met online content",
      "Klanten in Nederland en Duitsland",
      "Facturatie vindt als één pakket plaats",
    ],
    clientType: "Eenmanszaak",
    year: "2025",
    complexity: "Hoog",
    minutes: "45–60 min",
    fee: 110,
    deadline: "binnen 4 dagen",
    missing: 2,
    match: 74,
    status: "PUBLISHED",
    customerQuestion:
      "Moet dit pakket als één prestatie of als verschillende prestaties worden behandeld voor de btw?",
    aiAnswer:
      "De btw-behandeling hangt af van de economische realiteit, de samenhang en wat voor de klant de hoofdprestatie vormt. De plaats van dienst moet per klanttype worden vastgesteld.",
    externalAi:
      "Een ander AI-systeem adviseerde om voor alle onderdelen standaard 21% btw te rekenen, zonder onderscheid naar klantlocatie.",
    source: "Richtlijn 2006/112/EG, samengestelde prestaties",
    sourceType: "Wet- en regelgeving",
    history: [{ label: "Gepubliceerd in het opdrachtenoverzicht", date: "Maandag · 10:12" }],
  },
  {
    id: "BTW-1014",
    title: "Btw-vrijstelling bij gemengde zorg- en trainingsactiviteiten",
    category: "Btw",
    tags: ["btw-vrijstelling", "gemengde prestaties"],
    summary:
      "Een praktijk combineert vrijgestelde zorg met betaalde trainingen voor professionals. Er is behoefte aan scheiding in administratie en aftrek van voorbelasting.",
    facts: [
      "Zorgactiviteiten en trainingen vanuit één praktijk",
      "Deelnemers zijn deels ondernemers",
      "Gezamenlijke huur- en marketingkosten",
    ],
    clientType: "Bv",
    year: "2024",
    complexity: "Hoog",
    minutes: "60–90 min",
    fee: 135,
    deadline: "binnen 7 dagen",
    missing: 4,
    match: 68,
    status: "IN_REVIEW",
    customerQuestion:
      "Welke omzet valt onder de vrijstelling en hoe verdelen we de gezamenlijke kosten?",
    aiAnswer:
      "De vrijstelling moet per concrete prestatie worden beoordeeld. Voor gemengde kosten is een onderbouwde verdeelsleutel nodig; directe toerekening heeft de voorkeur.",
    source: "Wet op de omzetbelasting 1968, art. 11",
    sourceType: "Wet- en regelgeving",
    history: [
      { label: "In behandeling bij adviseur", date: "12 september · 15:30" },
      { label: "Betaling ontvangen", date: "12 september · 10:05" },
    ],
  },
  {
    id: "IB-1008",
    title: "Fiscale afwikkeling van een scheiding met eigen woning",
    category: "Inkomstenbelasting",
    tags: ["eigen woning", "scheiding"],
    summary:
      "Na een scheiding blijft één partner in de woning wonen. Overdracht, hypotheekrente en de verdeling van het eigenwoningforfait moeten correct worden verwerkt.",
    facts: [
      "Gezamenlijke woning en hypotheek",
      "Scheiding uitgesproken in 2024",
      "Eén partner blijft voorlopig wonen",
    ],
    clientType: "Particulier",
    year: "2024",
    complexity: "Hoog",
    minutes: "45–60 min",
    fee: 85,
    deadline: "binnen 5 dagen",
    missing: 1,
    match: 63,
    status: "DELIVERED",
    customerQuestion:
      "Hoe verwerken we de woning en hypotheek in de aangifte over het overgangsjaar?",
    aiAnswer:
      "De verwerking hangt af van eigendomsverhouding, moment van vertrek en afspraken over de woning. De renteaftrekperiode moet afzonderlijk worden gecontroleerd.",
    source: "Wet inkomstenbelasting 2001, hoofdstuk 3",
    sourceType: "Wet- en regelgeving",
    history: [
      { label: "Antwoord beschikbaar", date: "8 september · 11:20" },
      { label: "Definitief advies ingediend", date: "7 september · 17:02" },
    ],
  },
];
