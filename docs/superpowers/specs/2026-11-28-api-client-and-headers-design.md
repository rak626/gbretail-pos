# API Client Consolidation and Header Ownership — Design

## Intent

Two follow-ups to the project audit: stop app code from calling the low-level HTTP transport directly, and stop page and API layers from both emitting the same security headers.

## Goals

- One app-facing API for shops, counters and users; `apiClient.ts` remains the only HTTP transport.
- One owner per response layer for security headers: Next owns pages, Hono owns `/api/*`.
- No behavior change to requests, auth flow, error handling or caching.

## Non-goals

- The other ~141 `any` tokens in POS — separate cleanup.
- Merging `apiClient.ts` into `api.ts` — the transport is a distinct concern and is directly unit-tested.
- Changing the backend's standalone header configuration.

## Constraints

- POS AGENTS.md: no large files; `api.ts` is already sizable, so new wrappers live in a focused module and are re-exported from `api.ts`.
- Existing importers of `@/lib/api` must keep working; `setMemoryTokenStore` and `API_BASE` exports stay in `apiClient.ts`.
- Next 16 path patterns support negative lookahead in `headers()` source (`/((?!api|...).*)`), per `node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md`.
- `cache-control: no-store` on API responses stays in `src/app/api/[...path]/route.ts`.

## Approaches

### App-facing API

1. **Domain facade only (chosen).** Add typed wrappers for shops/counters/users, migrate the three admin pages and `authApi`'s non-auth helpers, keep `apiClient` internal. Small diff, no behavior change.
2. Merge `apiClient.ts` into `api.ts`. Large diff, rewrites transport tests, no functional gain.
3. Type the raw call sites in place. Smaller diff but leaves two visible conventions.

### Headers

1. **Scope Next headers to pages (chosen).** Exclude `/api` and static assets in `next.config.ts`; Hono owns API headers. Keeps the standalone backend secure.
2. Remove Hono `secureHeaders`. Would strip headers from the standalone Node/Worker backend.
3. Align both CSP strings. Still two owners; drift would return.

## Design

- New `src/lib/adminApi.ts` exports typed wrappers: `fetchShops`, `createShop`, `updateShop`, `deleteShop`, `fetchCounters`, `createCounter`, `deleteCounter`, `fetchUsers`, `createUser`, `updateUser`, `deleteUser`. Generic result types let callers keep their existing row shapes without `as any`.
- `api.ts` re-exports those names so `@/lib/api` remains the single app-facing import.
- `authApi.ts` keeps only `loginApi`, `fetchMe`, `logoutApi`; its `fetchCounters`/`fetchShops` move to `adminApi.ts` and their three importers move to `@/lib/api`.
- `next.config.ts` header source becomes `/((?!api|_next/static|_next/image|favicon.ico).*)`.
- Verification: unit tests for wrapper paths/methods/params, plus live responses showing one CSP/HSTS on `/api/health` and the Next CSP on `/`.
