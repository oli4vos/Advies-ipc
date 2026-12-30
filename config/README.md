# Centrale configuratie — de rode loper

Deze map is de **enige bron van waarheid** voor alles wat per merk of
rechtsgebied verschilt. Code bevat geen domeinkennis: de Python-backend leest
deze bestanden voor alle regels (onderwerpen, triage, prijzen, termijnen,
vergoedingen, bronnen) en de Next.js-frontend leest ze tijdens de build voor
alle teksten, kleuren en onderwerpen.

```
config/
├── platform.json          vaste kern voor elk merk: antwoordstructuur (7 delen),
│                          routes (gratis / specialist / doorverwijzing), "Ik weet het niet"
├── domains/<id>.json      domeinpakket: kennis en regels van één rechtsgebied
├── demo/<domein>.json     fictieve werkruimte-inhoud bij één domein (expert, voorbeelden, vragen)
├── brands/<id>.json       merk: naam, kleuren, teksten, juridische gegevens, gekoppeld domein
└── templates/             sjablonen voor een nieuw domein, de demo-inhoud en een nieuw merk
```

## Lagen

| Laag | Bestand | Wat staat erin | Wie leest het |
| --- | --- | --- | --- |
| Platform | `platform.json` | Antwoordcontract, routes, standaardmerk | backend + frontend |
| Domein | `domains/<id>.json` | Onderwerpen, intakevragen, triage, prijsbanden, termijnen, oriëntatieteksten, bronnen, toelatingseisen voor experts, regelgeving, demovoorbeeld | backend (regels) + frontend (weergave) |
| Demo | `demo/<domein>.json` | Fictieve specialist, voorbeeldteksten en voorbeeldvragen voor de werkruimte | frontend (demo) + backend (validatie, en lokaal de naam van de specialist) |
| Merk | `brands/<id>.json` | Naam, logo-letter, kleuren, lettertypen, SEO, alle paginateksten, juridische gegevens, platformfee, links | frontend (+ backend voor validatie) |

Teksten in een merk kunnen verwijzen naar het domein met tokens:
`{brand.name}`, `{brand.tagline}`, `{domain.name}`,
`{domain.vocabulary.question}`, `{domain.vocabulary.expert}`,
`{domain.vocabulary.expertPlural}`, `{domain.vocabulary.domainLabel}`,
`{price.from}`. Zo blijft één merktekst bruikbaar als het domein wisselt.

## Demo-inhoud

Elk domein heeft precies één bestand in `demo/` met dezelfde naam. De inhoud is
altijd fictief: gebruik nooit echte dossiers en presenteer de specialist niet
als geverifieerd. De backend gebruikt alleen de naam van de specialist, en alleen
in een lokale, test- of demo-omgeving. Bij het starten controleert de backend dat
de inhoud bij het domeinpakket past:

- elke voorbeeldvraag noemt een bestaand onderwerp, bestaande intakevragen en
  geldige antwoorden (datums als `JJJJ-MM-DD`);
- `code` is uniek en begint met de `casePrefix` van het domein en een streepje
  (`AR-1042`); twee domeinen mogen niet dezelfde `casePrefix` hebben;
- een vraag met status `DELIVERED` heeft `answerSections` met elk onderdeel van
  het antwoord voor dat onderwerp;
- `examples.reviewSections` bevat minimaal de vaste kern, eventueel aangevuld
  met de extra onderdelen van het onderwerp in `demo.exampleTopic`.

## Vaste opbouw van het antwoord

Een specialist kan alleen een compleet antwoord indienen. De onderdelen zijn:

1. de vaste kern uit `answerContract` in `platform.json` (zeven onderdelen);
2. de extra onderdelen die het onderwerp noemt in `extraAnswerFields`. Label en
   hulptekst staan in `answerTemplate.extraFields` van hetzelfde domeinpakket.

Bij "Ik weet het niet" geldt alleen de kern. De API geeft de onderdelen per
vraag mee als `answer_template`, weigert een leeg, te lang (meer dan 5000
tekens) of onbekend onderdeel, en stelt zelf de doorlopende tekst samen. Labels
worden met het antwoord bewaard: een latere wijziging in `/config` verandert
geleverde antwoorden niet.

## Triageregels

Een regel in `outOfScope` of `freeRoute` geldt als een van de `keywords` in de
situatie of de kernvraag van de klant staat. Hoofdletters tellen niet en een deel van een woord
telt ook (`loon` past op `loonstrook`). Is een los trefwoord te ruim, voeg dan
`alsoKeywords` toe (optioneel): er moet dan **ook** een woord uit die lijst
voorkomen. Met `exceptKeywords` (optioneel) geldt de regel juist **niet** als een
woord uit die lijst voorkomt.

```json
{
  "keywords": ["mijn aanvraag"],
  "alsoKeywords": ["afgewezen", "geweigerd"],
  "exceptKeywords": ["verlof"]
}
```

`outOfScope` gaat altijd vóór `freeRoute`. Test bij elke regel ook een gewone
vraag die er niet onder mag vallen: zet beide zinnen in
`server/tests/data/triage_cases.json`. De server en de statische demo worden met
datzelfde bestand getest.

## Kleuren

Kleuren zijn zescijferige hexcodes (`#1b2433`). De tekstkleuren `ink` en `muted`
moeten op de achtergrond `paper` minimaal contrast 4,5:1 hebben; anders start de
API niet. `accent` wordt niet gecontroleerd: de frontend-build maakt daar zelf
een leesbare variant van voor kleine tekst.

## De schakelaar

Eén waarde bepaalt welk merk (en dus welk domein) draait:

| Waar | Variabele | Standaard |
| --- | --- | --- |
| Backend | `FISCALE_BRAND` | `defaultBrand` in `platform.json` |
| Frontend (build) | `LOPER_BRAND` | `defaultBrand` in `platform.json` |

```bash
# hele site op het geparkeerde fiscale merk
LOPER_BRAND=fiscale-lijn npm --prefix frontend run build
FISCALE_BRAND=fiscale-lijn uvicorn app.main:app   # vanuit server/
```

Zet beide op hetzelfde merk. De frontend kan dit controleren via
`GET /api/v1/platform`.

Elke vraag legt vast onder welk merk, welk domeinpakket en welke versie ze is
ontstaan (`brand_id`, `domain_pack_id`, `domain_pack_version`). Een lopende
vraag blijft bij dat pakket, ook als een ander merk actief is.

**Wat er gebeurt als u een pakket wijzigt.** Bij het aanmaken bewaart de API
route, prijs, onderwerp, oriëntatie, de onderdelen van het antwoord en de
intake-antwoorden met hun vraagtekst. Bevestigt de klant de tekst voor
specialisten, dan bepaalt de API route, oriëntatie en labels opnieuw uit die
tekst; de getoonde prijs en een zelf gekozen onderwerp blijven staan. Daarna
veranderen ze niet meer. Al het andere,
zoals de regels en grenzen voor extra informatie, volgt de nieuwste inhoud van
het pakket: `domain_pack_version` is een aantekening, geen archief. Verhoog
`version` daarom bij elke inhoudelijke wijziging en verwijder of hernoem geen
pakket waar nog vragen op lopen. Vragen van vóór migratie `0010` hebben geen
momentopname. Bestaat hun onderwerp niet meer, dan weigert de API een antwoord
met een duidelijke melding.

## Placeholders

Onaf werk is altijd zichtbaar:

- Een tekst die begint met `TODO:` wordt op de site gemarkeerd getoond
  (gestippelde rand) en blokkeert een start in staging of productie. Dat geldt
  voor platform, merk en domein. In `demo/` telt `TODO:` wel mee in de lijst,
  maar blokkeert het de start niet: demo-inhoud komt daar nooit op de site.
- Een sleutel `_todo` is een notitie voor het team (bijvoorbeeld "prijzen
  valideren"). Die wordt in de lijst getoond, maar blokkeert de start niet.

Overzicht van alles wat nog open staat:

```bash
cd server && python -m app.platform_config          # actief merk
cd server && python -m app.platform_config --all    # alle merken
cd frontend && npm run placeholders                 # zelfde lijst, vanuit de frontend
```

## Status

| Status | Betekenis |
| --- | --- |
| `TEMPLATE` | Sjabloon. Valideert, maar start nooit. |
| `PARKED` | In ontwikkeling of geparkeerd. Draait lokaal en in de demo, niet in staging of productie. |
| `ACTIVE` | Live-klaar. Vereist voor staging en productie, samen met nul `TODO:`-teksten. |

## Een nieuw rechtsgebied uitrollen (checklist)

1. **Bestanden aanmaken** met één opdracht (vanuit `server/`):

   ```bash
   python -m app.platform_config new --domain huurrecht --brand huurhulp \
       --domain-name "Huurrecht" --prefix HR
   ```

   Dit maakt domein, demo-inhoud en merk uit de sjablonen, met de juiste id's,
   codes en koppeling en status `PARKED`. `--domain-name` en `--prefix` zijn
   optioneel. Bestaat het domein al, dan komt alleen het merk erbij. Bestaande
   bestanden worden nooit overschreven en bij een fout wordt niets aangemaakt.
   Het resultaat start en bouwt direct, met zichtbare placeholders.
2. **Onderwerpen invullen:** per onderwerp een herkenbare situatie (ik-vorm),
   trefwoorden, de feiten die altijd nodig zijn, een oriëntatietekst en een bron.
   `unknown` is gereserveerd voor "Ik weet het niet".
3. **Triage:** wanneer doorverwijzen (`outOfScope` met doorverwijspartner),
   wanneer gratis informatie volstaat (`freeRoute` met openbare bron), signalen
   voor complexiteit en spoed. Zie "Triageregels".
4. **Prijzen:** drie banden (`LOW`, `MEDIUM`, `HIGH`) en de grenzen voor de
   toeslag bij extra informatie.
5. **Experts en regelgeving:** toelatingseisen (registratie, ervaring,
   verzekering) en regelgevingsvlaggen (vergunningplicht, voorbehouden
   handelingen, beschermde titels). Laat dit juridisch toetsen.
6. **Merk en demo invullen:** naam, kleuren, teksten en juridische gegevens in
   `brands/<id>.json` (zie "Kleuren"); fictieve voorbeeldvragen in `demo/<domein>.json`.
7. **Controleren:** `python -m app.platform_config --all` en
   `pytest tests/test_platform_config.py` (vanuit `server/`), daarna
   `LOPER_BRAND=<id> npm run build` (vanuit `frontend/`).
8. **Placeholders wegwerken** tot de lijst leeg is. Laat inhoud valideren door
   minimaal twee experts uit het domein.
9. **Activeren:** zet domein en merk op `ACTIVE`. Leg het besluit vast in
   `docs/PRODUCT-STRATEGY.md`.

## Contract

De vorm van de bestanden ligt vast op twee plekken die gelijk moeten blijven:

- `server/app/platform_config/models.py` (Pydantic; onbekende velden worden geweigerd)
- `frontend/app/platform/types.ts` (TypeScript; de build controleert de bestanden)

Voeg je een veld toe, pas dan beide aan, plus de sjablonen.
