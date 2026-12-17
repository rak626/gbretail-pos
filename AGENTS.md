# GB Retail POS — project guide

Shop-floor POS for GB Retail: fast billing, inventory, orders, khata, analytics and shop administration. This repo is a Next 16 App Router application; the API is a standalone Hono backend that Next rewrites `/api/*` to server-side in production.

## Stack and layout

- Next 16 (App Router), React, TypeScript (`strict` + `noUncheckedIndexedAccess`), Tailwind 4, shadcn-style UI components, Zustand.
- `src/app/(pos)/` — billing and orders. `src/app/(admin)/` — inventory, customers, ledger, analytics, settings, users, admin.
- `src/components/` — UI and feature components; `src/lib/` — API, receipt, formatting and helpers; `src/store/` — Zustand stores.
- `next.config.ts` — production `/api/*` rewrite to `API_PROXY_TARGET` (the standalone backend container). It fails the build if production has neither that value nor `NEXT_PUBLIC_API_URL`; local dev talks to `:4000` directly.
- Before writing Next framework code, read the relevant guide under `node_modules/next/dist/docs/`. `next dev` may re-add its own generated rules block here.

## Environments

- Local dev: Next on `:3000`, backend on `:4000`. `.env.development` sets `NEXT_PUBLIC_API_URL=http://localhost:4000`.
- Production: `NEXT_PUBLIC_API_URL` is unset. Calls are relative to same-origin `/api/*`, which Next rewrites to the backend container (`API_PROXY_TARGET`, set for Production and Preview on Vercel), so auth cookies stay first-party. Never put a localhost URL on Vercel. Preview deployments proxy to the production backend, so treat preview writes as production writes.
- `.env.local` is for local-only values (demo credentials flag, Vercel token). `.vercelignore` excludes env files from uploads; `scripts/check-client-bundle.mjs` fails the build if an absolute localhost URL reaches the client bundle.
- Local seeded login: `owner1@shop.local` / `owner123`; demo hints are hidden unless `NEXT_PUBLIC_SHOW_DEMO_CREDS=1`.

## Auth and data access

- Access token is in memory only; refresh token is an httpOnly cookie. Never persist tokens in localStorage.
- Refresh uses the cookie only (`POST /api/auth/refresh`, no body).
- App code imports from `@/lib/api`. `apiClient.ts` is the only transport; do not call it directly from pages/components.
- Roles are enforced server-side: `SUPER_ADMIN` (platform, no billing), `SHOP_OWNER` (full shop), `STAFF` (billing; inventory only with `canManageInventory`). Client checks are UX only.
- Sessions rotate on refresh with reuse detection; logging in elsewhere against the same database can revoke earlier sessions.
- `useCatalogStore.loadCatalog()` is the catalog source; call `invalidate()` after any inventory mutation. The Dexie `products` table is a speed cache only — writes require the server.
- The offline queue (`src/lib/offlineQueue.ts`, re-exported from `api.ts`) retries orders on network/5xx failures and treats 4xx as terminal. It is not offline catalog writing.

## API conventions

- List endpoints prefer `?cursor&limit → { nextCursor }`; legacy `?page` is deprecated.
- CSV import uses `POST /api/products/batch` (≤500 rows), never sequential `POST /api/products`.
- Downloads use `apiClient.download()` (authenticated), never `window.open` on a bare URL.
- Search, pagination and filtering are backend-driven; do not reimplement them in the browser.

## Receipts and branding

- `src/lib/receipt/` is pure, unit-testable thermal receipt HTML generation. `src/lib/print.ts` prints it through a same-origin iframe.
- **Receipts carry no brand logo.** Do not add the mark back; shop identity, GST lines, barcode and footer are enough.
- Brand artwork is in `public/brand/`: `primary.webp` (login, 404) and `pos-icon.webp` (headers via `BrandLogo`). Keep the `EST. 1992` tagline.
- Keep UI copy minimal: no explanatory business-process hints on login, settings, dialogs or lists.

## Commands

```bash
npm run dev         # Next on :3000
npm run typecheck   # strict TypeScript, no emit
npm run lint        # eslint . --max-warnings 0
npm test            # Vitest unit tests
npm run test:e2e    # Playwright; needs seeded backend on :4000
npm run smoke:proxy # login -> me -> refresh -> me through one origin
npm run build       # next build + bundle guard (production needs API_PROXY_TARGET)
```

Run `npm run typecheck` before every change, then `typecheck + lint + tests` before claiming work is done. E2E specs live in `e2e/` (login, billing, khata) and use `owner1@shop.local`.

## CI

- `.github/workflows/test.yml` — typecheck, lint, unit tests.
- `.github/workflows/e2e.yml` — `e2e` checks out the public backend repo as `backend/`, seeds Postgres 16, starts the API on `:4000`, then runs Playwright with `PLAYWRIGHT_API_URL`. `proxy-smoke` builds POS with `API_PROXY_TARGET` and runs the same specs plus `npm run smoke:proxy` against `http://localhost:3001`, exercising the production rewrite path.
- Both workflows use public GitHub repos; no PAT is needed.

## Code quality

- Keep files small, modular and easy to maintain; split large files instead of growing them.
- Follow standard TypeScript practices: explicit types at boundaries, no new `any`, small focused modules.
- ESLint 9 flat config enforces correctness. Legacy debt rules (`no-explicit-any`, unused vars, some React Compiler rules) are disabled with comments; do not re-enable casually.
- Ask before committing, pushing, merging, publishing a release, or changing production configuration.
