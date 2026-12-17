<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

Also read `../AGENTS.md`, `../docs/PRODUCT-STRATEGY.md` and `../docs/ARCHITECTURE-BLUEPRINT.md` before changing product behaviour.

Frontend-specific rules:

- Keep customer wording in plain Dutch for the target audience of the active brand and domain pack. Internal domain and marketplace terminology belongs in expert/admin views.
- The GitHub Pages export is a fictional demo; do not imply secure uploads, authentication, live legal or tax sources or real payments.
- Preserve keyboard focus, reduced-motion support, responsive behaviour and the customer/advisor/admin separation.
- Do not introduce Next.js API routes for business logic; use the Python FastAPI backend through `app/lib/api.ts`.
- Keep the frontend layered: page components own presentation and navigation;
  hooks own orchestration and server-authoritative workspace state;
  `app/lib/api.ts` owns HTTP/auth/provider calls; `app/lib/*-mapper.ts` owns
  API-to-screen translation. Do not duplicate fetches, auth headers, case
  mapping or demo/API branching inside screens.
