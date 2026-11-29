# API Client Consolidation and Header Ownership

## Context

Two follow-ups to the POS audit. App code currently mixes two conventions: most data access goes through the typed `@/lib/api` facade, but the three admin pages and `authApi.ts` call `apiClient` directly with raw paths and `as any`. Separately, Next and Hono both emit CSP/HSTS/X-Frame-Options on `/api/*` responses, so those responses carry duplicate security headers.

The chosen approaches (approved 2026-11-28) are: add typed domain wrappers and migrate raw call sites, keeping `apiClient` as the only transport; and scope Next's `headers()` to pages so Hono owns API headers.

Working directory throughout: `/home/rakesh/workstation/projects/gbretail/gbretail-pos`. Do not commit or push unless asked (all fixes 1–3 remain uncommitted in both repos).

## Task 1: Write failing tests for the admin API wrappers

Create `src/lib/adminApi.test.ts` using vitest, following `src/lib/apiClient.test.ts` conventions: `vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:4000")`, `setMemoryTokenStore({ getState: () => ({ accessToken: "t" }) })`, a `jsonResponse` helper and a `fetch` spy. Assert on the URL and `init.method`/`init.body` for each wrapper.

Cover, with one test per wrapper group:
- `fetchShops<T>()` → GET `/api/shops`, returns `{ shops }`.
- `fetchCounters<T>(shopId?)` → GET `/api/counters` and `/api/counters?shopId=s1` (no `shopId=` when omitted), returns `{ counters }`.
- `fetchUsers<T>()` → GET `/api/users`, returns `{ users }`.
- `createShop` / `updateShop` / `deleteShop` → POST, PATCH, DELETE on `/api/shops` and `/api/shops/s1`; `updateShop` returns `data.shop`.
- `createCounter` / `deleteCounter` → POST `/api/counters`, DELETE `/api/counters/c1`.
- `createUser` / `updateUser` / `deleteUser` → POST `/api/users`, PATCH/DELETE `/api/users/u1`.

Run `npx vitest run src/lib/adminApi.test.ts` and confirm it fails only because `src/lib/adminApi.ts` does not exist yet.

## Task 2: Implement `src/lib/adminApi.ts`

Create the module with:

```ts
import { apiClient } from "@/lib/apiClient";

export type CounterRow = { id: string; shopId: string; name: string; isActive: boolean };
export type ShopRow = { id: string; code?: string | null; name: string; address?: string | null; isActive?: boolean };
export type UserRow = { id: string; shopId: string | null; email: string; name: string; role: string; isActive: boolean; counterId?: string | null; canManageInventory?: boolean };

export async function fetchShops<T = ShopRow>(): Promise<{ shops: T[] }>
export async function fetchCounters<T = CounterRow>(shopId?: string): Promise<{ counters: T[] }>
export async function fetchUsers<T = UserRow>(): Promise<{ users: T[] }>
export async function createShop<T = ShopRow>(payload: { name: string; address?: string | null }): Promise<T>  // returns data.shop
export async function updateShop<T = ShopRow>(id: string, payload: Record<string, unknown>): Promise<T>      // returns data.shop
export async function deleteShop(id: string): Promise<void>
export async function createCounter(payload?: Record<string, unknown>): Promise<void>  // POST with `{}` when omitted
export async function deleteCounter(id: string): Promise<void>
export async function createUser(payload: Record<string, unknown>): Promise<void>
export async function updateUser(id: string, payload: Record<string, unknown>): Promise<void>
export async function deleteUser(id: string): Promise<void>
```

Preserve the existing response-object shapes (`{ shops }`, `{ counters }`, `{ users }`) so callers of `fetchCounters` do not change shape. Use `apiClient.get(path, params?, opts?)` for the `shopId` query string — no manual URL building, no `as any`.

Re-export all of the above from `src/lib/api.ts` with `export { ... } from "@/lib/adminApi";` so `@/lib/api` remains the single app-facing import. Do not remove any existing export from `api.ts`.

Run `npx vitest run src/lib/adminApi.test.ts` and confirm all tests pass.

## Task 3: Migrate raw call sites

Replace `apiClient` imports and calls, one file at a time. After each file run `npx tsc --noEmit`.

- `src/app/(admin)/admin/page.tsx`: import `fetchShops`, `fetchCounters`, `createShop`, `updateShop`, `deleteShop` from `@/lib/api`. Keep the local `ShopRow` type by calling `fetchShops<ShopRow>()` and `fetchCounters<{ id: string; name: string; isActive: boolean }>(s.id)`. Remove the `as any` on the counters params. Replace PATCH/POST/DELETE calls with the wrappers.
- `src/app/(admin)/settings/page.tsx`: import `fetchCounters`, `fetchUsers`, `fetchShop`, `updateShop`, `createCounter`, `deleteCounter` from `@/lib/api`. Note: this page reads a full shop via `GET /api/shops/:id`; add `fetchShop<T = Record<string, unknown>>(id): Promise<T>` to `adminApi.ts` (returns `data.shop`) and cover it in `adminApi.test.ts` before using it. Keep `data.shop` behavior for the receipt save by calling `updateShop<Record<string, unknown>>(...)`. Remove all direct `apiClient` calls.
- `src/app/(admin)/users/page.tsx`: import `fetchUsers`, `fetchShops`, `createUser`, `updateUser`, `deleteUser`, and `fetchCounters` from `@/lib/api`. Keep local row types via generics. Preserve every success-path `setUsers`/`load()` call exactly as-is.
- `src/lib/authApi.ts`: delete `fetchCounters` and `fetchShops` (now in `adminApi.ts`). Keep `loginApi`, `fetchMe`, `logoutApi` untouched.
- `src/app/login/page.tsx`, `src/store/authStore.ts`, `src/app/(admin)/users/page.tsx`: change the `fetchCounters` import to `@/lib/api`. Keep the `{ counters }` result shape; remove only the `as any` in `login/page.tsx` if the generic default makes it unnecessary.

Verify no app source outside `src/lib/apiClient.ts`, `src/lib/adminApi.ts`, `src/lib/api.ts`, `src/lib/offlineQueue.ts`, `src/lib/authApi.ts`, `src/lib/apiClient.test.ts` and `src/lib/offlineQueue.test.ts` imports `@/lib/apiClient`:

```
grep -rIn 'from "@/lib/apiClient"' src --include='*.ts' --include='*.tsx'
```

Also confirm there is no `as any` left in the three admin pages.

## Task 4: Scope Next security headers to pages

In `next.config.ts`, change the `headers()` entry source from `"/:path*"` to:

```
"/((?!api|_next/static|_next/image|favicon.ico).*)"
```

Leave the header list itself unchanged. This follows Next 16's documented negative-lookahead matcher pattern. `src/app/api/[...path]/route.ts` keeps `cache-control: no-store`; the backend's `secureHeaders` middleware stays as the sole owner of API security headers.

Add `next.config.test.ts` importing the config's `headers()` and asserting (a) the source excludes `api` and (b) the page headers still include CSP, X-Frame-Options and HSTS in production. This is a cheap regression guard; the live check in Task 5 proves behavior.

## Task 5: Full verification

Run, in order, capturing output:

```
cd /home/rakesh/workstation/projects/gbretail/gbretail-pos
npm run typecheck
npm run lint
npm test
```

Expected: typecheck clean, lint clean with `--max-warnings 0`, and all unit tests pass (previous baseline 56, plus the new adminApi and config tests).

Live header smoke test (needs a seeded backend on :4000, as in the E2E recipe already used for fixes 1–3):
- Start Next dev on :3001 and the seeded backend on :4000.
- `curl -sSI http://localhost:3001/` → expect the Next CSP (`connect-src 'self'`, `frame-ancestors 'none'`).
- `curl -sSI http://localhost:3001/api/health` → expect exactly one `Content-Security-Policy` header and one `Strict-Transport-Security` header (backend-owned), with no Next duplicate.
- Also run the existing E2E suite (`PLAYWRIGHT_API_URL=http://localhost:4000 npm run test:e2e`), expected 5/5.
- Clean up the dev server, backend process, symlinks and the temporary `gbretail_e2e` database afterwards.

Finally, re-run `npm run lint` and `npm test` once more after cleanup to confirm no generated artifacts were tracked. Report exact counts; do not claim success without current output.
