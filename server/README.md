# Fiscale Lijn server

Dit is de server-authoritative verticale MVP-slice. De bestaande statische GitHub Pages-demo blijft zonder backend werken; lokaal kan de frontend via deze API echte SQLite-persistentie gebruiken.

## Starten

```bash
cd server
python3 -m venv .venv
. .venv/bin/activate
pip install -e '.[dev]'
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

Open daarna de frontend op poort 3001:

```bash
cd frontend
npm run dev -- --port 3001
```

De frontend kiest op `localhost` automatisch `http://localhost:8000/api/v1`. Op GitHub Pages blijft fictieve client-side demo-data actief.

## Belangrijkste endpoints

- `POST /api/v1/cases` — intake, mockstructurering, anonimisering en provenance;
- `GET /api/v1/cases/{id}` — volledige gestructureerde casus;
- `GET /api/v1/cases/{id}/anonymisation-preview` — origineel versus geanonimiseerd;
- `POST /api/v1/cases/{id}/confirm-structure` — klantbevestiging van alle gedeelde teksten: `anonymized_text`, `question`, `external_ai_answer` en open `intake_answers`. Een weggelaten veld houdt de automatisch geanonimiseerde waarde; een leeg AI-antwoord wordt niet gedeeld. Alles wat uit de tekst is afgeleid (titel, samenvatting, feiten, labels, ontbrekende feiten, oriëntatie en route) wordt altijd opnieuw opgebouwd; de getoonde prijs en een zelf gekozen onderwerp blijven staan. Hoort de aangepaste vraag buiten het domein, dan krijgt ze de status `REFERRED`;
- `POST /api/v1/cases/{id}/attachments` — document met het formulierveld `share_with_expert` (standaard `false`). De gekozen specialist leest alleen gedeelde documenten, pas na betaling en onder een neutrale naam;
- `POST /api/v1/admin/cases/{id}/publish` — server-side publicatiegate;
- `POST /api/v1/cases/{id}/review` — definitief antwoord van de gekozen specialist, als `answer_sections` per onderdeel uit `answer_template`; elk onderdeel is verplicht en de server stelt `final_answer` samen;
- `GET /api/v1/jobboard` en `GET /api/v1/cases` — uitsluitend casussen van het actieve merk; op het jobboard alleen gepubliceerde;
- `GET /api/v1/admin/audit-logs` — metadata-auditlog zonder volledige fiscale teksten.

Twee gelijktijdige opdrachten op dezelfde casus (dubbelklik, twee tabbladen):
de eerste telt, de tweede krijgt een `409`. De kolom `cases.version` bewaakt dat.

## Testen

```bash
cd server
. .venv/bin/activate
pytest
```

Alle analyse is lokaal en voorspelbaar. Er wordt in deze fase geen externe AI-provider, betaalprovider of documentopslag aangeroepen.

## Demo-aanmelding

De API accepteert in de lokale demo alleen een expliciete Bearer-token. Dit is
geen productie-authenticatie, maar voorkomt dat een schermrol automatisch
toegang geeft tot alle casussen. Gebruik uitsluitend lokaal:

- `Bearer demo-customer` voor de klantdemo;
- `Bearer demo-advisor` voor de adviseurdemo;
- `Bearer demo-admin` voor beheerderscontrole.

De API weigert deze demo-identiteiten buiten `local`, `test` of `demo`. In
`staging` en `production` accepteert de API uitsluitend een geverifieerde
OIDC-JWT. De runtime weigert productie-start wanneer PostgreSQL, expliciete
CORS/hosts, private opslag of de OIDC-parameters ontbreken, als JWKS-URL of issuer
geen `https://` gebruikt, als MFA niet geldt voor `ADMIN` en `ADVISOR`, of als de
AI-provider niet bestaat.

De identity provider moet de platformrol als beheerde claim aanleveren via
`app_metadata.role` of de namespaced claim
`https://fiscale-lijn.nl/role`; een gewone profielclaim is niet vertrouwd.

## Productieconfiguratie

Gebruik de `FISCALE_`-variabelen uit de onderstaande lijst. Waarden zijn
provider-specifiek en mogen niet in Git worden opgeslagen:

```text
FISCALE_APP_ENV=production
FISCALE_DATABASE_URL=postgresql+psycopg://...
FISCALE_CORS_ORIGINS=https://app.example.nl
FISCALE_ALLOWED_HOSTS=api.example.nl
FISCALE_AUTH_MODE=oidc
FISCALE_AUTH_JWKS_URL=https://identity.example/.well-known/jwks.json
FISCALE_AUTH_ISSUER=https://identity.example/
FISCALE_AUTH_AUDIENCE=fiscale-lijn-api
FISCALE_STORAGE_MODE=private
```

Controleer na migratie:

```bash
alembic upgrade head
alembic check
curl -fsS https://api.example.nl/health
curl -fsS https://api.example.nl/ready
```

`/health` meldt alleen procesgezondheid; `/ready` controleert ook de database.
De OpenAPI-documentatie staat in staging en productie bewust uit. Voeg vóór
een betaalde pilot nog private object storage, rate limiting/WAF, monitoring,
identity-provider policy, expertverificatie, juridische voorwaarden en een
payment-ledger toe. GitHub Pages blijft uitsluitend de publieke fictieve demo.
