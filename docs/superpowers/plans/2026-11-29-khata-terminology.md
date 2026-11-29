# Khata Terminology Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace every user-visible "Ledger" with "Khata" while leaving routes, API paths, function names and the database model unchanged.

**Architecture:** Pure copy edits in POS components, metadata and manifest, plus one backend error message. No data flow or component structure changes.

**Tech Stack:** Next 16/React/TypeScript (POS), Hono (backend).

**Spec:** `docs/superpowers/specs/2026-11-29-khata-terminology-design.md`

## Global Constraints

- Change user-visible copy only: labels, headings, buttons, empty states, metadata, user-facing errors.
- Keep `/ledger`, `/api/ledger`, `fetchLedger`, `LedgerTab`, `LedgerEntryUI`, `ledger` tab values and the `LedgerEntry` Prisma model exactly as-is.
- Do not rename comments, test fixtures, API response keys or internal variable names.
- Do not commit or push unless asked.

## Review Focus

- A visible "Ledger" left on the sidebar, Khata page, analytics tab, payment button or metadata — verified by grep over rendered strings plus a browser check.
- A broken route or tab state caused by changing an internal value — verified by grep confirming `href: "/ledger"` and tab value `"ledger"` remain.
- A backend error that still says Ledger — verified by grep of route error strings.
- Accidental edits to API paths or Prisma model — verified by diff review and backend tests.

---

### Task 1: POS visible copy

**Files:**
- Modify: `src/components/Sidebar.tsx`, `src/app/(admin)/ledger/page.tsx`, `src/app/(admin)/analytics/page.tsx`, `src/components/analytics/LedgerTab.tsx`, `src/components/PaymentModal.tsx`, `src/app/layout.tsx`, `src/app/manifest.ts`

- [ ] **Step 1: Change labels and visible text**

- `Sidebar.tsx`: both `label: "Ledger"` → `label: "Khata"`; keep `href: "/ledger"`.
- `ledger/page.tsx`: `Ledger — Khata` → `Khata`; `Failed to load ledger` → `Failed to load khata`; `auto-creates a ledger entry` → `auto-creates a khata entry`.
- `analytics/page.tsx`: tab label `Ledger` → `Khata`; keep `value: "ledger"`.
- `LedgerTab.tsx`: `Ledger Analytics` → `Khata Analytics`; `No ledger activity` → `No khata activity`; `Ledger ageing in days from due date` → `Khata ageing in days from due date`.
- `PaymentModal.tsx`: `Add to Ledger — ${formatINR(grandTotal)}` → `Add to Khata — ${formatINR(grandTotal)}`.
- `layout.tsx`: description `track Khata ledger` → `track Khata`; remove keyword `"Ledger"`; metadata description `Khata ledger & profit analytics` → `Khata & profit analytics`.
- `manifest.ts`: description `Khata ledger & analytics` → `Khata & analytics`.

- [ ] **Step 2: Verify no visible Ledger remains in POS**

Run:
```
cd gbretail-pos
grep -rInE '>[^<{]*(Ledger|ledger)[^<{]*<|"[^"]*[Ll]edger[^"]*"' src --include='*.tsx' --include='*.ts' | grep -vE 'api/ledger|fetchLedger|LedgerTab|LedgerEntry|href: "/ledger"|value: "ledger"|const ledger|ledger\?|ledger\.|setLedger|/*' || echo none
```
Expected: no user-facing Ledger/ledger strings remain. Internal identifiers may still appear.

- [ ] **Step 3: Verify routes and checks**

Run: `npm run typecheck && npm run lint && npm test`
Expected: clean typecheck/lint; tests pass.

### Task 2: Backend visible error

**Files:**
- Modify: `../gbretail-backend/src/routes/ledger.ts`

- [ ] **Step 1: Change the error message**

Line 413: `"Ledger entry not found"` → `"Khata entry not found"`. Route path stays `/api/ledger`.

- [ ] **Step 2: Verify backend**

Run: `cd ../gbretail-backend && npm run typecheck && npm run lint && npm test`
Expected: clean typecheck/lint; tests pass.

### Task 3: Browser check

- [ ] **Step 1: Open the running POS on :3000 and confirm**

- Sidebar item reads **Khata** and navigates to `/ledger`.
- Page heading reads **Khata**.
- Analytics tab reads **Khata**; chart card reads **Khata Analytics**.
- Khata payment button reads **Add to Khata — ₹…**.
- No visible "Ledger" text on login, billing or settings.
