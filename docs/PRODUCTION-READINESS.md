# Productie-readiness

## Doel

De lokale MVP en GitHub Pages-demo mogen niet worden verward met een omgeving
waarin echte fiscale casussen, persoonsgegevens, documenten of betalingen veilig
kunnen worden verwerkt. Dit document beschrijft wat nu technisch is afgedekt en
wat nog nodig is voordat een beperkte betaalde pilot kan starten.

## Nu geïmplementeerd

- Productie/staging start fail-closed als PostgreSQL, private storage, expliciete
  hosts/CORS of OIDC-instellingen ontbreken.
- Demo-Bearer-tokens werken uitsluitend in `local`, `test` en `demo`.
- Productie-authenticatie heeft een OIDC-adapter die JWT-signaturen, issuer,
  audience, vervaldatum en subject controleert. Rollen worden alleen uit
  vertrouwde claims gelezen.
- Gebruikers worden op de identity-provider-subjectwaarde gekoppeld via
  migratie `0006_identity_provider_binding`.
- Publieke API-documentatie wordt in staging/productie uitgeschakeld.
- Trusted hosts, standaard security headers en een request-limiet zijn actief.
- `/health` en `/ready` maken verschil tussen procesgezondheid en
  database-readiness.
- De bestaande audit- en statuslaag blijft onderdeel van de domeinflow.
- De publieke GitHub Pages-site blijft een fictieve, client-side demo met een
  expliciete fictieve-data-gate; hij is geen productiefrontend.
- `server/` is de canonieke FastAPI-backend voor deze repository. Losse,
  niet-getrackte backend/deploymentconcepten in de werkmap zijn niet gevalideerd
  en mogen niet als productiepad worden geactiveerd zonder aparte review.
- De casus-analyse loopt via een providergrens met de lokale deterministische
  rule-engine als standaard. Er wordt zonder expliciete providerimplementatie
  geen externe AI-call gedaan en dus geen AI-kosten gemaakt.
- OIDC-sessies voor `ADMIN` en `ADVISOR` vereisen server-side een bevestigde
  MFA-assurance claim (`aal2`). Dit is de afdwingingslaag; het koppelen van een
  echte identity-provider en TOTP-enrollment blijft een aparte configuratie- en
  acceptatietaak.
- Lokale uploads lopen via `PENDING_SCAN` naar `CLEARED` of `REJECTED`. De
  kosteloze lokale scanner detecteert bestandstype, grootte en de EICAR-test;
  productie/staging moet `clamav` gebruiken voordat echte documenten worden
  toegelaten. Alleen `CLEARED`-documenten zijn downloadbaar. Zie
  [LOCAL-CLAMAV.md](LOCAL-CLAMAV.md) voor lokaal starten.

### Beveiligingsronde 17 december 2026

Uit de backendreview van december, met regressietests in
`server/tests/test_security_hardening.py`:

- `FISCALE_APP_ENV` wordt strikt gevalideerd en genormaliseerd; een onbekende
  naam weigert te starten en geldt overal als productie-achtig.
- Mockbetalingen werken alleen in `local`, `test` en `demo`. Daarbuiten geeft
  betalen een 503 totdat een echte betaalprovider met webhookverificatie is
  gekoppeld.
- Een OIDC-login wordt alleen op e-mailadres aan een bestaand account
  gekoppeld als de identity provider `email_verified: true` meldt, en nooit
  aan een demo-account of een al gekoppeld account.
- Demo-adviseursprofielen worden buiten demo-omgevingen niet aangemaakt of
  getoond.
- Bewerkt de klant de geanonimiseerde tekst, dan worden titel, samenvatting en
  feiten opnieuw opgebouwd en wordt de bewerking als klantprovenance
  vastgelegd.
- Vrije casusvelden en het antwoord van de klant op een informatievraag
  worden geanonimiseerd voordat een adviseur ze ziet.
- Een adviseur ziet alleen de eigen claim, niet die van andere adviseurs.
- Een informatievraag kan niet meer worden goedgekeurd als de casus de
  reviewfase heeft verlaten, en per casus staat maximaal één informatievraag
  open.
- Publicatie legt de handelende beheerder vast in historie en audit.

Nog open uit dezelfde review: optimistic locking/rijvergrendeling tegen
gelijktijdige claims, selecties, reviews en betalingen; een weigerroute voor
de klant bij een toeslag; afdwingen van het antwoordcontract in 7 delen;
magic-byte-controle en niet-blokkerende malwarescan bij uploads; streaming
requestlimiet voor chunked uploads.

### Privacy- en betrouwbaarheidsronde 30 december 2026

- De klant controleert alle teksten die specialisten zien: situatie, kernvraag,
  AI-antwoord en open intake-antwoorden. Alles wat daaruit is afgeleid, wordt
  opnieuw opgebouwd (migratie 0010).
- Specialisten krijgen geen herkomstgegevens of controlegetallen (hashes) van
  de originele tekst.
- Een document is alleen leesbaar voor de gekozen specialist na betaling én
  toestemming per document, onder een neutrale naam. Het document zelf wordt
  niet geanonimiseerd.
- Databasefouten zetten geen klanttekst meer in de log. Productie weigert te
  starten zonder verplichte MFA voor beheerders en specialisten.
- Gelijktijdige opdrachten op één vraag geven één succes en verder een 409.
- Verzonnen beoordelingen en matchscores verschijnen niet buiten demo-omgevingen.

Bekende grenzen: vragen die vóór migratie 0010 al waren gepubliceerd, houden hun
oude teksten. Losse namen zonder titel of rol worden niet automatisch herkend;
de controle door klant en beheerder blijft nodig. Doorverwijzen werkt op
trefwoorden. De doorverwijsteksten zijn nog niet door een jurist nagelezen.

## Kostenloze uitvoeringsroute

De MVP wordt in deze volgorde technisch opgebouwd zonder betaalde API-calls:

1. **Lokaal betrouwbaar maken.** SQLite, de mockprovider, fictieve demo-accounts
   en de bestaande API-tests blijven de standaard voor ontwikkeling.
2. **Providergrenzen sluiten.** AI-output komt alleen via
   `server/app/services/ai_provider.py`; een toekomstige provider moet dezelfde
   analyse-uitkomst, provenance, privacytests en kostenlimieten respecteren.
3. **Auth voorbereiden.** De backend vertrouwt geen frontendrol. In productie
   komen rollen uit een geverifieerde OIDC-claim en krijgen adviseurs/beheerders
   alleen toegang met `aal2`.
4. **Staging zonder klantdata.** Gebruik PostgreSQL, een test-identity-provider
   en private opslag met synthetische casussen. Test eigenaarschap, MFA,
   anonimisering, statusovergangen en herstel voordat een betaalde pilot start.
5. **Pas daarna externe diensten activeren.** Eerst een providerbudget en
   dataverwerkingsovereenkomst vastleggen; daarna kan een AI-adapter worden
   toegevoegd zonder de domeinworkflow te wijzigen.

De lokale mockprovider is daarmee geen tijdelijke losse demo-code, maar het
kostenloze contract waarmee alle toekomstige AI-providers vooraf getest worden.

## Nog verplicht vóór echte klantdata

### P0 — infrastructuur en toegang

1. Maak een aparte production/staging identity-provider aan en configureer
   OIDC-claims voor `CUSTOMER`, `ADVISOR` en `ADMIN`. Test account recovery,
   MFA, sessie-expiratie en offboarding.
2. Provision PostgreSQL met encrypted backups, least-privilege credentials,
   TLS en een gecontroleerd migratieproces.
3. Kies private object storage voor documenten met short-lived signed URLs,
   malware-scan, type/size allowlist en retention/deletion jobs. Nooit publieke
   bucket-URLs gebruiken.
4. Plaats de API achter TLS, een WAF/reverse proxy en rate limiting. De huidige
   requestlimiet is geen vervanging voor abuse-preventie op meerdere replicas.
5. Voeg secrets management, structured logs, uptime/latency/error monitoring,
   alerts en een incident/runbook toe.

### P0 — privacy en fiscale kwaliteit

1. Leg verwerkingsdoelen, grondslagen, bewaartermijnen, verwijdering,
   subverwerkers en verwerkersovereenkomsten vast; voer een DPIA uit waar nodig.
2. Laat expertidentiteit, NOB/RB-status, beroepsaansprakelijkheid,
   bevoegdheid en belangenconflicten handmatig verifiëren voordat een expert
   betaalde opdrachten ziet.
3. Maak een gecontroleerde bronlaag: bronversie, datum, conclusie, onzekerheid
   en ontbrekende feiten moeten aan het antwoord gekoppeld blijven.
4. Houd klantinput, extern aangeleverde AI-output, platform-AI,
   expertcorrecties en definitief antwoord als afzonderlijke provenance-lagen.
   Gebruik trainingsdata alleen na tweede anonimisering, expliciete toestemming
   of andere gedocumenteerde grondslag, kwaliteitslabel en opt-out.

### P1 — geldstromen en operationele volledigheid

1. Integreer pas na juridische/boekhoudkundige beoordeling een betaalprovider
   met webhook-signature verification, idempotency keys, refunds, chargebacks,
   ledger en reconciliation.
2. Voeg voorwaarden, privacyverklaring, cookie-/analyticskeuzes,
   aansprakelijkheidsgrenzen, facturatie en klachten-/geschilproces toe.
3. Voeg cancel/close/refund/conflict workflows, optimistic locking en
   notificatieherstel toe.
4. Voer een onafhankelijke security review uit en test backups, restore,
   autorisatie per object, PII leakage, uploadmisbruik en rate-limit bypass.

## Staging-gate

Een staging-release is pas geslaagd wanneer alle volgende controles groen zijn:

```bash
cd server
pip install -e '.[dev]'
alembic upgrade head
alembic check
pytest
python -m compileall -q app migrations
```

Daarnaast moet met een echte test-identity-provider worden vastgesteld dat:

- een klant alleen eigen casussen ziet;
- een adviseur uitsluitend geanonimiseerde gepubliceerde casussen ziet;
- een niet-geselecteerde adviseur geen review- of klantinformatie kan lezen;
- een beheerder elke publicatie- en statuswijziging terug kan vinden;
- verlopen, verkeerde audience/issuer en verkeerd ondertekende tokens worden
  geweigerd;
- `/docs` en `/openapi.json` niet publiek beschikbaar zijn;
- `/ready` faalt wanneer de database niet beschikbaar is.

## Bewuste grens

Deze commit maakt de backend production-aware en voorkomt een gevaarlijke
half-productieconfiguratie. Hij maakt nog geen productieplatform op zichzelf:
provideraccounts, private storage, juridische basis, monitoring, expert-KYC en
betalingen vereisen externe keuzes en mogen niet met fictieve defaults worden
geactiveerd.
