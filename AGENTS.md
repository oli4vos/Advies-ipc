# Project context for coding agents

Read this file before changing the product. The durable product rationale lives in `docs/PRODUCT-STRATEGY.md`; the technical blueprint lives in `docs/ARCHITECTURE-BLUEPRINT.md`; founder intent and unresolved assumptions live in `docs/FOUNDER-VISION-CONTEXT.md`.

The founder talks to one lead agent only. `docs/WERKWIJZE.md` defines who does
what, which decisions need the founder's approval, and the specialised agents in
`.claude/agents/`. `docs/README.md` lists which document is leading per subject.

## Product direction

Course change of 17 December 2026: see `docs/PRODUCT-STRATEGY.md` section 0.
It overrides older tax-only wording elsewhere in the docs.

- The product is a generic, multi-domain advice platform (working title
  **Loper**). One fixed thread: a person asks a question, AI structures it and
  gives free orientation, the person can submit it to a verified expert for
  validation, pays the expert through the platform, and the platform keeps a
  platform fee.
- The founder runs every brand. The platform is a "red carpet" rolled out
  repeatedly under separate brands per domain or audience. No licensing to
  third parties.
- Domain knowledge (topics, intake, AI instructions, scope limits, price bands,
  answer template, expert admission, regulatory flags) lives in versioned
  server-side domain packs, not in screen code. Brand name, theme and copy live
  in brand configuration.
- Tax ("Fiscale Lijn") is parked as the first, inactive domain pack. The
  first live domain is employment law (VSO/dismissal check plus short employer
  questions), confirmed by the founder on 17 December 2026; see
  `docs/MARKET-RESEARCH-LEGAL-DOMAINS.md`.
- Audience: consumers and businesses, chosen per domain on commercial
  attractiveness.
- Core customer language is domain-neutral: `vraag`, `expert`/`specialist`,
  `vaste prijs`. Domain packs supply domain wording. Reserve `casus`,
  `jobboard`, `claim` and `vergoeding` for expert/admin or internal interfaces.
- The customer starts with their situation, not a category. "Ik weet het niet"
  must remain a valid route.
- Accept free-form text, documents and an AI answer generated elsewhere. Never
  treat external or platform AI text as verified advice.
- Build generic, launch specific: one proven vertical beats a generic promise.

## Customer promise

1. A free route check structures the question and determines whether free/self-service help is enough, whether expert work is needed, or whether the question is out of scope and must be referred.
2. If expert work is needed, show scope, the recommended expert, responsibility and a clear total price before payment. Fixed scope/price is the pilot default; later, controlled market-based price differentiation may be introduced without an open reverse auction.
3. Extra information may increase the price only when the platform confirms it is necessary and the customer explicitly accepts it.
4. A final answer follows this fixed structure: short answer; impact; action now; deadline; uncertainties/missing facts; sources; when more help is needed. Domain packs may add fields but not remove these.

The public customer experience must not expose marketplace mechanics. The expert jobboard, admin controls and investor case are separate destinations, linked outside the primary customer journey.

## Responsibility and trust

- Intended legal model: the platform is an intermediary for intake, matching, payment and invoicing; the selected expert is responsible for the final advice within the agreed scope.
- This is a design assumption, not settled legal advice. Validate contracts, invoicing, professional liability, complaints and payment flows per domain with Dutch legal counsel before a paid pilot.
- Production expert onboarding must verify identity, the registration or qualification the domain pack requires, subject experience and professional liability insurance. Tax: active NOB or RB registration. Employment law: to be defined (e.g. NOvA registration, VAAN membership). Do not present demo profiles as verified.
- Check regulation per domain before activating it (e.g. licensed financial advice under the Wft, reserved litigation by lawyers, medical registration). Such flags belong in the domain pack.
- "No source, no firm conclusion." Always expose uncertainty and missing facts.
- Original input, anonymised output, customer-supplied AI, platform AI, sources and human corrections are separate, versioned records.
- Operational feedback is never automatically training data. Consent or another documented legal basis, purpose limitation, second de-identification, quality review and dataset approval are mandatory. Never promise that raw customer dossiers can be sold, used for fine-tuning or exposed through an MCP.

## Founder priorities

- Sell confidence: a bounded, expert-validated answer a person or business can act on, not "cheap AI advice".
- Human review and honest uncertainty are non-negotiable. AI can offer free orientation, triage and drafts; only a qualified expert can deliver the paid final advice.
- Complex, document-heavy, litigation or enterprise-wide work must be referred, not forced into this product.
- Measure early success through paid questions, use of the free route, returning customers, customer satisfaction and expert supply/quality. Treat margin and speed as learning metrics, not optimisation targets in the first phase.
- Build a venture-scale, diligence-ready company: traceable decisions, clear ownership, defensible data governance and no shortcuts that would obstruct investment or a future sale.

## Architecture constraints

- Python/FastAPI is the only backend technology. Business rules, authorisation, workflow, provider adapters and persistence belong in Python.
- Next.js is the frontend. Do not add backend business logic to Next.js routes.
- Use a modular monolith before microservices.
- GitHub Pages is a static, fictional product demo only. It may use browser storage for continuity but must never accept real dossiers.
- The local app can connect to the FastAPI API. Production requires real authentication, PostgreSQL, private document storage, payment webhooks and EU-oriented deployment.
- Critical state transitions are server-authoritative and audited.
- Frontend changes are layered: screens render and emit user intents, hooks
  orchestrate workspace state and workflows, `app/lib/api.ts` owns HTTP/auth
  calls, and mappers translate API records into screen models. Do not add
  direct `fetch` calls, provider-specific logic or duplicated case mapping to
  page components. Keep the GitHub Pages fallback behind the same boundary.

## Working rules

- Preserve unrelated user work and untracked files. Stage only the files belonging to the current change.
- Make small, traceable commits. Keep product/UX changes and documentation decisions in separate commits when practical.
- Test before push: tracked frontend typecheck/build, Python tests and at least one customer/advisor happy-path smoke test proportional to the change.
- Never commit secrets, real personal data or real tax files.
- Update `docs/PRODUCT-STRATEGY.md` and the architecture blueprint when a decision changes product positioning, responsibility, pricing, workflow, data provenance or deployment.
- Do not present demo-only controls or mock data as production-ready functionality.
- When a workflow or provider changes, update the central adapter/hook and its
  tests first so all screens adapt consistently. Record material layering or
  source-of-truth decisions in the architecture blueprint.

## Current public URLs

- Repository: `https://github.com/oli4vos/Advies-ipc`
- GitHub Pages demo: `https://oli4vos.github.io/Advies-ipc/`

The platform working title is "Loper"; "Fiscale Lijn" is the working name of the parked tax domain. The code and demo still use "Fiscale Lijn" until the rename is done as a separate, explicit change. Do not choose final brand names without a product decision.
