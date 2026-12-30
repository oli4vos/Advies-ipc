# Productstrategie en beslislog — Loper (werktitel)

Status: richtinggevend en bindend voor de MVP

Versie: 2.0

Datum: 17 december 2026 (sectie 0); 25 september 2026 (secties 1–12)

## 0. Koerswijziging 17 december 2026 — generieke motor, specifieke verticals

Besluit van de oprichter. Deze sectie gaat voor op alle volgende secties waar
die strijdig zijn.

### 0.1 Wat het product nu is

Een **generiek adviesplatform voor alle kennisdomeinen**, met één vaste rode
draad:

1. iemand heeft een vraag en legt die voor;
2. AI structureert de vraag en geeft gratis, als zodanig gemarkeerde
   oriëntatie;
3. desgewenst legt de klant de vraag voor aan een geverifieerde expert ter
   validatie;
4. de klant betaalt de expert via het platform; het platform houdt een
   platformfee in.

### 0.2 Eén motor, meerdere eigen merken

- De oprichter runt alle merken zelf. Het platform is de "rode loper" die per
  domein of doelgroep opnieuw wordt uitgerold onder een eigen merk.
- Dit is geen licentiemodel voor externe partijen. Multi-tenancy is nodig voor
  merk, teksten, domeinpakketten en fee per merk, niet voor partnerbeheer.
- Domeinkennis (onderwerpen, intake, AI-instructies, scopegrenzen, prijsbanden,
  antwoordsjabloon, experttoelating, regelgevingsvlaggen) is configuratie in
  een **domeinpakket**, geen code per vertical.
- Uitwerking (22 december 2026): merken en domeinpakketten staan in `config/`
  en één schakelaar zet de hele site en API om naar een ander merk en domein.
  Onaf werk staat er als zichtbare `TODO:`-placeholder in en kan niet live.
  Zie `config/README.md` voor de uitrolchecklist en de blueprint, sectie 1b.
- Elke vraag krijgt een route: **gratis verder** (openbare informatie volstaat;
  een specialist blijft mogelijk), **specialist** (vaste prijs vooraf) of
  **doorverwijzing** (buiten de korte beoordeling, bijvoorbeeld een lopende
  procedure; wordt niet aan experts aangeboden).

### 0.3 Eerste domein

- **Fiscaal is geparkeerd.** Het bestaande fiscale werk blijft bewaard als
  eerste, inactief domeinpakket en als referentie.
- Het eerste live domein is juridisch. Op basis van
  [MARKET-RESEARCH-LEGAL-DOMAINS.md](./MARKET-RESEARCH-LEGAL-DOMAINS.md) is de
  aanbeveling **arbeidsrecht**, met de VSO-/ontslagcheck als wedge en korte
  werkgeversvragen als tweede doelgroep. **Bevestigd door de oprichter op
  17 december 2026.**

### 0.4 Doelgroep

- Iedereen: consumenten én ondernemers. Het criterium is commerciële
  aantrekkelijkheid per domein (omvang, financieel belang,
  betalingsbereidheid, afbakenbaarheid), niet een vooraf gekozen segment.
- Voor arbeidsrecht betekent dat werknemers (consument) en werkgevers (mkb).

### 0.5 Werktitel

- De neutrale werktitel van het platform is **Loper** (bevestigd door de
  oprichter op 17 december 2026). Merknamen per vertical
  volgen later. "Fiscale Lijn" is de werknaam van het geparkeerde fiscale
  domein en wordt niet meer als platformnaam gebruikt in nieuwe documenten.
- Er is nog geen merk- of domeinnaamonderzoek gedaan.

### 0.6 Wat blijft gelden

Ongewijzigd en nu domeinbreed:

- menselijke controle op ieder betaald eindantwoord; AI-output is altijd
  oriëntatie, nooit gevalideerd advies;
- geen bron, geen stellige conclusie; onzekerheid en ontbrekende feiten zijn
  altijd zichtbaar;
- het vaste antwoordcontract (kort antwoord; impact; actie nu; deadline;
  onzekerheden; bronnen; wanneer meer hulp nodig is);
- scope, expert, verantwoordelijkheid en totaalprijs zichtbaar vóór betaling;
  meerwerk alleen na platformcontrole en expliciet klantakkoord;
- geen publieke veiling of live onderbieden; marketplacemechaniek blijft
  onzichtbaar voor de klant;
- het bemiddelingsmodel (platform bemiddelt, expert is verantwoordelijk) onder
  voorbehoud van juridische validatie, nu per domein;
- strikte data- en provenancegovernance (sectie 8).

### 0.7 Wat verandert ten opzichte van secties 1–12

| Onderwerp | Was | Wordt |
| --- | --- | --- |
| Productscope | Belastinghulp voor het mkb | Generiek adviesplatform, per domein uitgerold |
| Eerste wedge | Btw, aftrekposten, loon | Arbeidsrecht (bevestigd), fiscaal geparkeerd |
| Doelgroep | Mkb en zzp | Consumenten en ondernemers, per domein gekozen op commerciële aantrekkelijkheid |
| Experttoelating | NOB/RB | Per domeinpakket; voor fiscaal NOB/RB, voor arbeidsrecht nog uit te werken (bijv. NOvA/VAAN) |
| Merk | Fiscale Lijn | Werktitel Loper; eigen merk per vertical |
| Klanttaal | Belastingvraag, belastinghulp | Domeinneutraal in de kern ("vraag", "expert", "vaste prijs"); domeintaal per pakket |
| Plaats van domeinkennis | Hardgecodeerd | Configuratie in domeinpakketten |

Secties 1–12 hieronder beschrijven het fiscale domein en blijven geldig als
uitwerking van dat (geparkeerde) domeinpakket en als voorbeeld van het niveau
van uitwerking dat ieder nieuw domein nodig heeft.

### 0.8 Nieuwe open besluiten

- toelatingsnorm voor arbeidsrechtexperts (advocaten, juristen of beide);
- prijsbanden en platformfee per domein (arbeidsrecht staat nu op aannames
  van €95 / €195 / €345 exclusief btw en 20% fee, als placeholder gemarkeerd);
- doorverwijspartners per domein (procedures, collectieve trajecten);
- merknaam per vertical en definitieve platformnaam;
- keuze van de AI-provider met EU-verwerking en kostenlimiet per vraag;
- juridische toets van het bemiddelingsmodel per domein.
- keuze van het tweede rechtsgebied, na gesprekken met partners.

De onderbouwing, de zeven vragen vóór elk nieuw rechtsgebied en de voorgestelde
besluiten staan in `ROLLOUT-ANALYSIS.md`. De voorstellen daar zijn nog geen
besluiten van de oprichter.

## 1. Kernbesluit (fiscaal domein, geparkeerd)

De langetermijnmissie is kwalitatief belastingadvies toegankelijker maken. De eerste doelgroep is echter bewust smaller: **Nederlandse middelgrote zzp'ers en mkb-ondernemers met bestedingsruimte, waaronder bv's en werkgevers, met een concrete, afgebakende belastingvraag**.

We beginnen niet met “belastingadvies voor iedereen” als marktboodschap. Dat is sympathiek maar te breed voor productontwerp, acquisitie, expertmatching en kwaliteitsbeheersing. Eerst bewijzen we één herhaalbare route voor het mkb; particuliere onderwerpen volgen pas nadat kwaliteit, liquiditeit en unit economics zijn aangetoond.

## 2. Waarom het mkb eerst

- De pijn is concreet en tijdgebonden: btw-aangifte, factuur, loonrun, brief of deadline.
- De ondernemer heeft vaak al een boekhouder, software-uitvoer, document of AI-antwoord, maar mist specialistische bevestiging.
- Kleine vragen passen slecht in traditionele adviestrajecten met hoge intakekosten.
- Zakelijke vragen zijn vaker af te bakenen in scope, behandeltijd en vaste prijs.
- Distributie kan lean via boekhouders, salarisadministrateurs, ondernemersnetwerken en softwarepartners.

De eerste wedge is **btw, aftrekposten/zakelijke kosten en werkgevers-/loonvragen**. Daarna volgen winst en inkomstenbelasting, bv/vennootschapsbelasting en internationaal ondernemen. Consumententhema's zoals eigen woning, scheiding en schenken blijven in het datamodel mogelijk, maar zijn geen primaire acquisitieboodschap.

## 3. Klantprobleem en taal

De klant denkt niet: “ik heb een fiscale casus voor een jobboard.” De klant denkt:

> Ik heb een belastingprobleem in mijn bedrijf. Wat moet ik doen, wanneer moet dat, wat kost hulp en wie is verantwoordelijk?

Daarom gelden deze taalregels:

| Klantomgeving | Adviseur/admin/intern |
| --- | --- |
| belastingvraag | fiscale casus |
| specialist | fiscaal adviseur / expert |
| vaste prijs | vergoeding / opdrachtwaarde |
| vraag voorleggen | casus publiceren |
| aanvullende informatie | information request |
| mijn vragen | casusdossier |

De klant hoeft nooit zelf de juiste belastingcategorie te kennen. “Ik weet het niet” is een volwaardige keuze en triggert triage.

## 4. Dienstenladder

### 4.1 Gratis routecheck

Doel: de vraag begrijpelijk maken en voorkomen dat iemand betaalt voor hulp die niet nodig is.

Output:

- samenvatting en concrete vraag;
- vermoedelijk onderwerp en urgentie;
- ontbrekende informatie;
- privacy-/anonimiseringscontrole;
- advies om zelf/gratis verder te gaan of een specialist in te schakelen.

### 4.2 Korte belastingcheck

Voor één afgebakende vraag. Werkhypothese voor de demo: vanaf €49 exclusief btw. Dit is geen definitieve prijslijst.

Output:

- controle door een passende specialist;
- vaste scope en prijs vooraf;
- één noodzakelijke verduidelijkingsronde;
- bronnen, onzekerheden en actieplan.

### 4.3 Specialistisch advies

Voor hoger risico, meer feiten of een korte deadline. De klant ontvangt eerst scope, specialist en vaste totaalprijs. Meerwerk kan alleen na platformcontrole van de noodzaak en expliciet klantakkoord.

### 4.4 Prijsontwikkeling

Een vaste totaalprijs per afgebakende scope is de veilige start voor de pilot. Op langere termijn mag de vergoeding verschillen op basis van complexiteit, benodigde tijd, urgentie en vraag/aanbod, zolang de klant vóór betaling een duidelijk totaalbedrag ziet en de kwaliteit niet ondergeschikt raakt aan de laagste prijs.

Een publieke prijsveiling of live onderbieden past niet bij de kwaliteitsbelofte. Eventuele toekomstige aanbiedingen van adviseurs blijven besloten, met minimumprijzen en kwaliteitsdrempels.

## 5. Marketplace zonder marktplaatsfrictie

Het jobboard is essentieel voor adviseurs, maar onzichtbaar als mechaniek in de primaire klantreis.

Besluit voor de eerste MVP:

1. adviseurs kunnen passend werk vinden en interesse tonen;
2. het platform adviseert de klant standaard één topmatch met een uitlegbare reden;
3. maximaal twee alternatieven kunnen worden getoond als er werkelijk keuze is;
4. adviseurs zien elkaars aanbod niet en kunnen elkaar niet live onderbieden;
5. prijsdumping wordt begrensd door minimumprijzen en kwaliteitsdrempels;
6. de klant kiest en betaalt pas nadat scope, totaalprijs en verantwoordelijkheid duidelijk zijn.

Dit combineert concurrentie aan de aanbodzijde met weinig keuzestress aan de klantzijde.

## 6. Kwaliteitsbelofte

Een overtuigende tekst is geen bewijs van kwaliteit. Voor productie bestaat kwaliteit uit:

- geverifieerde identiteit;
- relevante opleiding, registratie of aantoonbare vakbekwaamheid;
- passende onderwerpservaring en afgeronde vergelijkbare opdrachten;
- actieve NOB- of RB-registratie als productie-baseline, naast identiteit, ervaring en verzekering;
- beroepsaansprakelijkheidsverzekering;
- geverifieerde reviews na betaalde opdrachten;
- brononderbouwing en zichtbare geldigheidsdatum;
- expliciete onzekerheid en ontbrekende feiten;
- een klachten- en herbeoordelingsroute.

De vaste structuur van ieder eindantwoord is:

1. kort antwoord;
2. wat dit voor de onderneming betekent;
3. wat de ondernemer nu moet doen;
4. deadline;
5. onzekerheden en ontbrekende informatie;
6. bronnen;
7. wanneer extra hulp nodig is.

## 7. Juridische en commerciële rol

Het gekozen werkmodel is bemiddeling:

- Fiscale Lijn organiseert intake, anonimisering, matching, betaling, facturatie en kwaliteitsworkflow.
- De klant sluit de adviesopdracht met de gekozen specialist.
- De specialist is verantwoordelijk voor het eindadvies binnen de afgesproken scope.
- Het platform factureert of incasseert namens de specialist via een gereguleerde betaalprovider en ontvangt een transparante platformvergoeding.

Dit model is een productbesluit onder voorbehoud. Voor een betaalde pilot moeten een Nederlandse jurist en fiscalist/accountant ten minste voorwaarden, informatieplichten, facturatie, btw, aansprakelijkheid, klachten, refunds en de betaalproviderconstructie valideren.

## 8. Privacy, AI en trainingsdata

- Een klant mag vrije tekst, documenten en een elders gegenereerd AI-antwoord aanleveren.
- Externe AI-output blijft als `CUSTOMER_SUPPLIED_EXTERNAL_AI` herkenbaar en wordt nooit stilzwijgend platformadvies.
- Origineel, geanonimiseerd dossier, platform-AI, bronnen, expertfeedback en eindadvies zijn afzonderlijke, versioned artefacten.
- De klant keurt de adviseurzichtbare anonimisering goed vóór publicatie.
- AI ondersteunt structurering, risicosignalering, bronvoorstel en controle, maar levert nooit zonder menselijk akkoord het eindadvies.
- Operationele feedback wordt niet automatisch trainingsdata. Hergebruik vereist een vastgelegd doel, rechtsgrond/toestemming, tweede de-identificatie, kwaliteitsselectie en datasetgoedkeuring. Verkoop, fine-tuning of MCP-ontsluiting van casusdata is geen standaard productrecht maar een afzonderlijk, streng goed te keuren datagebruik.

## 9. Lean operatie

De service moet lage externe en supportkosten houden zonder kwaliteitsverlies:

- vrije intake in plaats van een lang formulier;
- deterministische regels vóór dure AI-runs;
- AI alleen voor taken waar het aantoonbaar tijd bespaart;
- maximum van één standaard verduidelijkingsronde in de korte check;
- vaste antwoordtemplates en kwaliteitschecks;
- self-service status en notificaties;
- geen open onderhandelingschat;
- modulair Python-backend en vervangbare providers;
- partnerdistributie vóór brede betaalde acquisitie.

De eerste stuurgetallen zijn betaalde vragen, gebruik van de gratis routecheck, terugkerende klanten, klanttevredenheid en beschikbare/geactiveerde gekwalificeerde experts. Doorlooptijd en marge worden gevolgd als leermetrics, maar niet als primaire optimalisatie vóór product-market fit.

Lean betekent niet dat privacy, aansprakelijkheid of broncontrole worden overgeslagen.

## 10. Demo versus productie

De GitHub Pages-site is een publieke, fictieve productdemo. Browseropslag, mockbetaling, demo-identiteiten en lokale bestandsmetadata mogen functionaliteit laten ervaren, maar worden altijd als demo gemarkeerd.

Voor productie zijn minimaal nodig: echte authenticatie en objectautorisatie, PostgreSQL, private documentopslag met malwarecontrole, betrouwbare anonimisering, formele expertverificatie, juridische documenten, payment webhooks, monitoring en incidentprocessen.

## 11. Besluiten die nog openstaan

- definitieve merknaam;
- definitieve prijspunten en minimumprijzen per complexiteit;
- exacte kwalificatie-eisen per specialisme;
- keuze en juridische inrichting van betaalprovider/facturatie;
- servicelevels, klachtenregeling en restitutiebeleid;
- voorwaarden en opt-out voor hergebruik van expertfeedback;
- pilotkanaal: boekhouder, salarisadministrateur, softwarepartner of directe acquisitie.

## 12. Oprichtersvisie als besliskader

De oprichter wil een venture-scale platform bouwen dat vanaf het begin due-diligence- en verkoopklaar is. De kern is niet “AI-belastingadvies”, maar een gecontroleerd specialistantwoord met voldoende zekerheid om als ondernemer te handelen en de onderbouwing bij een controle te begrijpen.

De niet-onderhandelbare waarden zijn menselijke controle, geen loze beloften, zichtbare onzekerheid en een geruststellende, toegankelijke ervaring. Gratis AI-oriëntatie kan waardevol zijn; een betaald eindadvies is altijd menselijk gecontroleerd. Zeer complexe, documentzware of enterprisebrede vragen worden gericht doorverwezen in plaats van kunstmatig in een korte check geperst.

De volledige, gedateerde context en de consequenties voor agents staan in [FOUNDER-VISION-CONTEXT.md](./FOUNDER-VISION-CONTEXT.md). Bij conflict is deze oprichtersvisie leidend, tenzij een later gedateerd productbesluit deze expliciet vervangt.

Nieuwe agents mogen deze punten niet stilzwijgend invullen. Als een wijziging één van deze beslissingen raakt, moet dit document worden bijgewerkt met datum, keuze en rationale.
