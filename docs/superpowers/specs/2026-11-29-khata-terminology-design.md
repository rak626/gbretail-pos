# Khata Terminology — Design

## Intent

Use the locally familiar word **Khata** everywhere a user sees "Ledger". Keep the underlying routes, API paths, function names and database model as `ledger` so nothing breaks.

## Goals

- Every user-visible label, heading, button, empty-state, metadata string and user-facing error says Khata, not Ledger.
- Existing URLs (`/ledger`, `/api/ledger`) and the `LedgerEntry` Prisma model stay unchanged.
- No behavior or data-model change.

## Non-goals / anti-goals

- Renaming POS internals (`fetchLedger`, `LedgerTab`, `LedgerEntryUI`, state variables) — separate cleanup.
- Renaming backend routes or Prisma models — breaking change requiring migration and release.
- Touching comments, tests fixtures or API response keys — not user-visible.

## Approach chosen

**User-facing copy only.** The other options were copy + POS internals (larger diff, no user benefit) and full API/DB rename (breaking, needs backend release). Chosen because the user's goal is domain familiarity for staff, not a code refactor.

## Exact changes

**POS**
- `src/components/Sidebar.tsx`: nav labels `Ledger` → `Khata`; keep `href: "/ledger"`.
- `src/app/(admin)/ledger/page.tsx`: heading `Ledger — Khata` → `Khata`; error `Failed to load ledger` → `Failed to load khata`; empty-state `auto-creates a ledger entry` → `auto-creates a khata entry`.
- `src/app/(admin)/analytics/page.tsx`: tab label `Ledger` → `Khata`; keep tab value `"ledger"`.
- `src/components/analytics/LedgerTab.tsx`: `Ledger Analytics` → `Khata Analytics`; `No ledger activity` → `No khata activity`; `Ledger ageing in days from due date` → `Khata ageing in days from due date`.
- `src/components/PaymentModal.tsx`: `Add to Ledger — ₹…` → `Add to Khata — ₹…`.
- `src/app/layout.tsx`: title/description/keywords use Khata without "ledger" (e.g. `track Khata`, keyword `Khata` instead of `Ledger`).
- `src/app/manifest.ts`: description `Khata ledger & analytics` → `Khata & analytics`.

**Backend**
- `src/routes/ledger.ts`: user-facing 404 message `Ledger entry not found` → `Khata entry not found`. Route path stays `/api/ledger`.

## Verification

- `grep` for user-visible `Ledger`/`ledger` strings in POS source and backend route error messages returns none.
- POS typecheck, lint, unit tests; backend typecheck, lint, tests.
- Browser check: sidebar, Khata page heading, analytics tab and khata payment button.
