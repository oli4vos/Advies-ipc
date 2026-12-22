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
├── brands/<id>.json       merk: naam, kleuren, teksten, juridische gegevens, gekoppeld domein
└── templates/             sjablonen voor een nieuw domein en een nieuw merk
```

## Lagen

| Laag | Bestand | Wat staat erin | Wie leest het |
| --- | --- | --- | --- |
| Platform | `platform.json` | Antwoordcontract, routes, standaardmerk | backend + frontend |
| Domein | `domains/<id>.json` | Onderwerpen, intakevragen, triage, prijsbanden, termijnen, oriëntatieteksten, bronnen, toelatingseisen voor experts, regelgeving, demovoorbeeld | backend (regels) + frontend (weergave) |
| Merk | `brands/<id>.json` | Naam, logo-letter, kleuren, lettertypen, SEO, alle paginateksten, juridische gegevens, platformfee, links | frontend (+ backend voor validatie) |

Teksten in een merk kunnen verwijzen naar het domein met tokens:
`{brand.name}`, `{brand.tagline}`, `{domain.name}`,
`{domain.vocabulary.question}`, `{domain.vocabulary.expert}`,
`{domain.vocabulary.expertPlural}`, `{domain.vocabulary.domainLabel}`,
`{price.from}`. Zo blijft één merktekst bruikbaar als het domein wisselt.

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
ontstaan (`brand_id`, `domain_pack_id`, `domain_pack_version`). Latere
herberekeningen gebruiken dat pakket, niet het pakket dat op dat moment actief is.

## Placeholders

Onaf werk is altijd zichtbaar:

- Een tekst die begint met `TODO:` wordt op de site gemarkeerd getoond
  (gestippelde rand) en blokkeert een start in staging of productie.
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

1. **Domein kopiëren:** `cp config/templates/domain.json config/domains/<id>.json`.
   Zet `id` gelijk aan de bestandsnaam en `status` op `PARKED`.
2. **Onderwerpen invullen:** per onderwerp een herkenbare situatie (ik-vorm),
   trefwoorden, de feiten die altijd nodig zijn, een oriëntatietekst en een bron.
   `unknown` is gereserveerd voor "Ik weet het niet".
3. **Triage:** wanneer doorverwijzen (`outOfScope` met doorverwijspartner),
   wanneer gratis informatie volstaat (`freeRoute` met openbare bron), signalen
   voor complexiteit en spoed.
4. **Prijzen:** drie banden (`LOW`, `MEDIUM`, `HIGH`) en de grenzen voor de
   toeslag bij extra informatie.
5. **Experts en regelgeving:** toelatingseisen (registratie, ervaring,
   verzekering) en regelgevingsvlaggen (vergunningplicht, voorbehouden
   handelingen, beschermde titels). Laat dit juridisch toetsen.
6. **Merk kopiëren:** `cp config/templates/brand.json config/brands/<id>.json`.
   Vul naam, kleuren, teksten en juridische gegevens in en zet
   `primaryDomain` op het nieuwe domein.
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
