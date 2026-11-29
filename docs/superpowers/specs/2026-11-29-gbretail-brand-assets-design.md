# GB Retail Brand Assets — Design

## Intent

Replace the generic cart/store icons with the official assets in `GB_Retail_Assets_20261129_074506.zip`, using Version 1 (primary logo) and Version 3 (POS icon) as agreed, and add a monochrome Version 3 to thermal receipts.

## Decisions from the conversation

- Unified brand lockup across the POS; no more lucide cart/store icon standing in for the logo.
- Tagline is **EST. 1992** under the wordmark (the reference image's "SINCE 2026" is not used).
- Version 3 sits where the cart icon is today; Version 1 is the full-color lockup for large brand moments.

## Assets and where they go

All source files stay in the downloaded zip. Only the formats the app actually renders are copied into `public/brand/`:

| Asset | Source file | Used in |
|---|---|---|
| `primary.webp` | `1_Primary_Logo_hires.webp` | Login page brand block; 404 page brand line |
| `pos-icon.webp` | `3_POS_Icon_hires.webp` | `TopBar`, `PosTopStrip`, mobile `Sidebar` — replaces the cart tile |
| `pos-icon-mono.png` | derived from `3_POS_Icon_4x_hires.png` (1-bit threshold) | Top of thermal receipts, above the shop name |

App icons are regenerated from Version 3 at the sizes Next expects: `icon.svg` (vector redraw of the GB monogram), `icon.png` (32×32), `apple-icon.png` (180×180), `favicon.ico` (multi-size).

Version 2 (cream on dark green), Version 4 (packaging), 4× PNGs and JPGs are print/Brand-kit assets, not rendered by this repo; they stay in the zip. There is no A4 invoice surface in the POS repo — only the thermal receipt template exists — so no invoice change is made here.

## Placement details

- **Headers** (`TopBar.tsx`, `PosTopStrip.tsx`, mobile `Sidebar.tsx`): Version 3 icon at the same 36–40px footprint, followed by the wordmark `GB Retail` and a small `EST. 1992` line. Existing shop/counter badges and actions stay in place.
- **Login** (`src/app/login/page.tsx`): Version 1 lockup replaces the store icon + `GB Retail Login` title. The form and demo-credentials block are unchanged.
- **404** (`src/app/not-found.tsx`): Version 1 lockup replaces the plain text brand line.
- **Receipt** (`src/lib/receipt/template.ts`): monochrome Version 3 centred at the top of `.head`, above the shop name, sized for 58/80mm paper. Existing GST/store/footer lines stay.
- **Metadata** (`src/app/layout.tsx`, `src/app/manifest.ts`): app name/tagline unchanged; favicon/icon assets point at the new files.

## Non-goals

- `gbretail-online` and the backend repo.
- Changing the CSS `--primary` token or the whole UI colour scheme.
- Packaging/goods artwork (Version 4) — no surface for it in this app.

## Verification

- `npm run typecheck`, `npm run lint`, `npm test`.
- Live browser check of header and login against the local dev server.
- Receipt HTML preview checked for the monochrome mark above the shop header.
- Favicon/icon files load with the expected dimensions.
