# GB Retail Brand Assets Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace generic cart/store icons with the official GB Retail assets (Version 3 in headers/favicons/receipts, Version 1 on login/404) and add the `EST. 1992` tagline everywhere.

**Architecture:** Copy only web-rendered formats from the supplied zip into `public/brand/`, derive a 1-bit monochrome POS icon for thermal receipts, and add one shared `BrandLogo` component so all headers use the same lockup. The receipt template remains a pure HTML string generator with one new image tag.

**Tech Stack:** Next 16 App Router, React 19, Tailwind 4, Vitest + Testing Library, ImageMagick (`magick`) and `sharp` for asset conversion.

**Spec:** `docs/superpowers/specs/2026-11-29-gbretail-brand-assets-design.md`

## Global Constraints

- Tagline is exactly `EST. 1992`; do not use `SINCE 2026` from the reference screenshot.
- Use only Version 1 (`1_Primary_Logo_hires.webp`) and Version 3 (`3_POS_Icon_hires.webp`, `3_POS_Icon_4x_hires.png`) from `/home/rakesh/Downloads/GB_Retail_Assets_20261129_074506.zip`.
- Source zip stays untouched; 4× PNGs, JPGs, Version 2 and Version 4 are not copied into the repo.
- Do not change CSS `--primary`, app name, or existing shop/counter badges.
- Do not commit or push unless asked.

## Review Focus

- A 32px favicon or header icon that is unreadable — pinned by the asset dimension/decode test and a live visual check.
- A broken asset path after deployment — pinned by the asset test plus `curl` checks on the running dev server.
- Wrong tagline year — pinned by the `BrandLogo` test asserting `EST. 1992` and by visual check.
- Thermal receipt mark printing grey/pixelated — pinned by asserting the generated mono PNG is 1-bit and by a receipt template test for the centred image tag.
- Full-colour Version 1 asset used where only a small icon fits (header) — pinned by the header code using `BrandLogo` (Version 3), not `primary.webp`.

---

## File structure

- Create `public/brand/primary.webp`, `public/brand/pos-icon.webp`, `public/brand/pos-icon-mono.png` — web assets.
- Replace `src/app/icon.svg`, `src/app/icon.png`, `src/app/apple-icon.png`, `src/app/favicon.ico` — app icons derived from Version 3.
- Create `src/components/BrandLogo.tsx`, `src/components/BrandLogo.test.tsx` — shared icon + wordmark + tagline.
- Create `src/app/brand-assets.test.ts` — asset decode/dimension contract.
- Modify `src/components/TopBar.tsx`, `src/components/pos/PosTopStrip.tsx`, `src/components/Sidebar.tsx` — use `BrandLogo`.
- Modify `src/app/login/page.tsx`, `src/app/not-found.tsx` — use Version 1 lockup.
- Modify `src/lib/receipt/template.ts`, `src/lib/receipt/template.test.ts` — monochrome mark on receipts.

### Task 1: Brand assets and app icons

**Files:**
- Create: `public/brand/primary.webp`, `public/brand/pos-icon.webp`, `public/brand/pos-icon-mono.png`
- Replace: `src/app/icon.svg`, `src/app/icon.png`, `src/app/apple-icon.png`, `src/app/favicon.ico`
- Test: `src/app/brand-assets.test.ts`

**Interfaces:**
- Produces: the exact public URLs `/brand/primary.webp`, `/brand/pos-icon.webp`, `/brand/pos-icon-mono.png` consumed by later tasks.

- [ ] **Step 1: Write the failing asset test**

`src/app/brand-assets.test.ts`: use `sharp` and `node:fs` to assert (a) each of the three files under `public/brand/` exists and decodes, (b) `pos-icon.webp` is square and at least 512px, (c) `pos-icon-mono.png` reports `colorspace: "Gray"` and is 1-bit (PNG color type 0), and (d) `icon.png` is exactly 32×32 while `apple-icon.png` is exactly 180×180. Read files from `process.cwd()`, no network.

- [ ] **Step 2: Run it and verify it fails**

Run: `npx vitest run src/app/brand-assets.test.ts`
Expected: FAIL because `public/brand/` files do not exist yet.

- [ ] **Step 3: Copy and derive the assets**

```bash
mkdir -p public/brand
cp /tmp/opencode/gbretail-assets/1_Primary_Logo_hires.webp public/brand/primary.webp
cp /tmp/opencode/gbretail-assets/3_POS_Icon_hires.webp public/brand/pos-icon.webp
magick /tmp/opencode/gbretail-assets/3_POS_Icon_4x_hires.png \
  -colorspace Gray -threshold 58% -resize 600x600\> -type bilevel -depth 1 \
  public/brand/pos-icon-mono.png
magick /tmp/opencode/gbretail-assets/3_POS_Icon_2x_hires.png -resize 32x32\! src/app/icon.png
magick /tmp/opencode/gbretail-assets/3_POS_Icon_2x_hires.png -resize 180x180\! src/app/apple-icon.png
magick /tmp/opencode/gbretail-assets/3_POS_Icon_2x_hires.png -define icon:auto-resize=64,48,32,16 src/app/favicon.ico
```

Replace `src/app/icon.svg` with a hand-written vector of the Version 3 mark: pale green rounded tile, dark green `GB` monogram with one leaf and a bottom swoosh (keep `role="img" aria-label="GB Retail"`).

- [ ] **Step 4: Run the asset test**

Run: `npx vitest run src/app/brand-assets.test.ts`
Expected: PASS with all four assertions satisfied. Inspect `public/brand/pos-icon-mono.png` visually — dark GB on white, no grey gradient.

### Task 2: Shared `BrandLogo` component

**Files:**
- Create: `src/components/BrandLogo.tsx`, `src/components/BrandLogo.test.tsx`

**Interfaces:**
- Consumes: `/brand/pos-icon.webp` from Task 1.
- Produces: `BrandLogo({ className?: string, compact?: boolean })` — default renders the icon, `GB Retail` wordmark and `EST. 1992`; `compact` renders only the icon with `alt="GB Retail"`.

- [ ] **Step 1: Write the failing component test**

`src/components/BrandLogo.test.tsx`: render `<BrandLogo />` and assert `getByAltText("")` has `src="/brand/pos-icon.webp"`, `getByText("GB Retail")` and `getByText("EST. 1992")` are present. Render `<BrandLogo compact />` and assert the wordmark and tagline are absent and the image has `alt="GB Retail"`.

- [ ] **Step 2: Run it and verify it fails**

Run: `npx vitest run src/components/BrandLogo.test.tsx`
Expected: FAIL because `BrandLogo` does not exist.

- [ ] **Step 3: Implement the component**

Use a plain `<img>` (not `next/image`) because the asset is tiny and already sized. Decorative image gets `alt=""` when the wordmark is present. Keep the icon at `size-9` (36px) by default; wordmark `font-bold text-[15px] leading-none`, tagline `text-[9px] font-semibold tracking-[0.16em] text-primary leading-none mt-0.5`. Accept `className` for layout.

- [ ] **Step 4: Run the component test**

Run: `npx vitest run src/components/BrandLogo.test.tsx`
Expected: PASS.

### Task 3: Headers and sidebar use the new mark

**Files:**
- Modify: `src/components/TopBar.tsx`, `src/components/pos/PosTopStrip.tsx`, `src/components/Sidebar.tsx`

**Interfaces:**
- Consumes: `BrandLogo` from Task 2.

- [ ] **Step 1: Replace the cart tile in both headers**

In `TopBar.tsx` and `PosTopStrip.tsx`, replace the `ShoppingCart` tile and the `GB RETAIL` text div with `<BrandLogo className="shrink-0" />`. Remove the now-unused `ShoppingCart` import. Keep the vertical separator, `ShopBadge`, `CounterPicker` and all right-side actions unchanged.

- [ ] **Step 2: Replace the mobile sidebar brand**

In `Sidebar.tsx` mobile drawer header, replace the cart tile and `GB RETAIL` text with `<BrandLogo />`. Keep the close button.

- [ ] **Step 3: Verify**

Run: `npm run typecheck && npm run lint && npm test`
Expected: typecheck/lint clean, all tests pass (previous baseline 69 plus the new tests from Tasks 1–2).

### Task 4: Login and 404 use Version 1

**Files:**
- Modify: `src/app/login/page.tsx`, `src/app/not-found.tsx`

**Interfaces:**
- Consumes: `/brand/primary.webp` from Task 1.

- [ ] **Step 1: Replace the login brand block**

In `login/page.tsx`, replace the `Store` tile and the `ShieldCheck` + `GB Retail Login` title with `<img src="/brand/primary.webp" alt="GB Retail — EST. 1992" className="mx-auto h-auto w-full max-w-[280px]" />`. Keep a visually hidden `<h1>` with `GB Retail Login` for screen readers and remove the now-unused `Store`/`ShieldCheck` imports. Leave the form, demo credentials and offline banner untouched.

- [ ] **Step 2: Replace the 404 brand line**

In `not-found.tsx`, replace the `GB Retail POS · Error code: 404` text with the same primary logo image at `max-w-[220px]`, keeping the error code text beside or below it.

- [ ] **Step 3: Verify**

Run: `npm run typecheck && npm run lint`
Expected: clean. Then load `/login` and a 404 route in the running dev server and confirm both images render.

### Task 5: Monochrome mark on thermal receipts

**Files:**
- Modify: `src/lib/receipt/template.ts`, `src/lib/receipt/template.test.ts`

**Interfaces:**
- Consumes: `/brand/pos-icon-mono.png` from Task 1.

- [ ] **Step 1: Write the failing receipt test**

Add to `src/lib/receipt/template.test.ts`: generate a receipt with `generateReceiptHtml` and assert the HTML contains `<img class="brand-mark" src="/brand/pos-icon-mono.png"` and that the image tag appears before `<div class="store">`. Assert the CSS contains `.brand-mark img` and a width no larger than `22mm` for 58mm paper.

- [ ] **Step 2: Run it and verify it fails**

Run: `npx vitest run src/lib/receipt/template.test.ts`
Expected: FAIL because the template has no brand mark.

- [ ] **Step 3: Add the mark to the template**

Add `const brandMark = '<div class="brand-mark"><img src="/brand/pos-icon-mono.png" alt="" /></div>';` and render it as the first child of `<div class="head">`, before `headerHtml(shop)`. Add CSS: `.brand-mark { margin: 0 auto 1mm; } .brand-mark img { width: 20mm; max-width: 100%; height: auto; display: block; }`. Do not change the store/GST/footer lines or the `Powered By` line.

- [ ] **Step 4: Run the receipt tests**

Run: `npx vitest run src/lib/receipt/template.test.ts`
Expected: PASS.

### Task 6: Full verification

- [ ] **Step 1: Project checks**

Run from `gbretail-pos`: `npm run typecheck && npm run lint && npm test`
Expected: clean typecheck/lint; all unit tests pass (baseline 69 + Task 1, 2 and 5 tests).

- [ ] **Step 2: Live checks against the running dev server on :3000**

- `curl -sSI http://localhost:3000/brand/primary.webp` → 200, `content-type: image/webp`.
- Same for `/brand/pos-icon.webp` and `/brand/pos-icon-mono.png`.
- Open `/login` in a browser: Version 1 logo visible with `SINCE 1992` in the artwork.
- Open the POS billing page as owner: Version 3 icon + `GB Retail` + `EST. 1992` in the header.
- Trigger a receipt print preview and confirm the monochrome mark sits above the shop name.

- [ ] **Step 3: Final re-run and status**

Run `npm run lint && npm test` once more after the visual checks and report exact counts. Confirm `git status --short` shows only intended files; do not commit.
