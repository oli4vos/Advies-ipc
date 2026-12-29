# Werkwijze

Vastgelegd op 29 december 2026, op verzoek van de oprichter.

De oprichter praat met één hoofdagent. De hoofdagent verdeelt het werk, controleert het resultaat, commit en pusht, en rapporteert in gewoon Nederlands. Kleine agents doen elk één soort werk en praten niet met de oprichter.

## Wanneer de hoofdagent akkoord vraagt

Alleen bij:

- samenvoegen naar `main` of iets publiek live zetten;
- kosten, contracten of accounts bij externe partijen;
- echte klanten, echte dossiers of echte persoonsgegevens;
- juridische keuzes: de rol van het platform, voorwaarden, toelating van specialisten, aansprakelijkheid;
- het verdienmodel, prijzen, een definitieve merknaam of een nieuw rechtsgebied dat live gaat;
- werk of gegevens verwijderen die niet te herstellen zijn.

Al het andere beslist de hoofdagent zelf. Keuzes met gevolgen voor later komen in de documentatie.

## De agents

De instructies staan in `.claude/agents/`.

| Agent | Doet | Mag wijzigen |
|---|---|---|
| `domeinpakket` | rechtsgebied, merk en demo-inhoud | `config/` |
| `backend-bouwer` | regels, API en database | `server/` |
| `frontend-bouwer` | site, intake en werkruimte | `frontend/` |
| `tester` | de hele keten nalopen, per merk | niets |
| `privacy-security` | toegang, privacy en beveiliging | niets |
| `inhoud-controle` | wetsverwijzingen en klantteksten | niets |
| `documentatie` | md-bestanden kort en juist houden | `*.md` |

## Verloop van een ronde

1. De hoofdagent legt eerst het contract vast als meerdere delen veranderen: `config/`, `server/app/platform_config/models.py` en `frontend/app/platform/types.ts`.
2. Bouwers werken tegelijk, elk in hun eigen map. Een fout in andermans map melden ze aan de hoofdagent; ze lossen die niet lokaal op.
3. `tester` loopt de keten na. `privacy-security` en `inhoud-controle` kijken mee als de wijziging hun onderwerp raakt.
4. De hoofdagent controleert de bevindingen, laat fouten herstellen en draait de tests zelf.
5. `documentatie` werkt de documenten bij.
6. De hoofdagent maakt kleine commits, pusht naar de werkbranch en rapporteert.
