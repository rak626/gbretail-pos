# GB Retail POS

Shop-floor billing, inventory, orders, khata and admin for GB Retail.

## Local development

Two processes: Next on `:3000`, backend on `:4000`.

```bash
# in gbretail-backend
npm run dev
# in gbretail-pos
npm run dev
```

`.env.development` sets `NEXT_PUBLIC_API_URL=http://localhost:4000`. Never set that value on Vercel.

## Production API proxy

Production is one origin: `https://gbretail-pos-web.vercel.app`. The browser calls `/api/*` on that origin and `next.config.ts` rewrites those requests server-side to the standalone Hono container at `https://gbretail-backend-api.vercel.app` (`API_PROXY_TARGET`). The backend's httpOnly cookies are host-only for the POS origin, so they stay first-party.

- `NEXT_PUBLIC_API_URL` is unset in production. Set `API_PROXY_TARGET` for **Production only**; leave it unset in Preview so preview builds fail closed instead of reaching production.
- The rewrite is resolved at **build time**. `next.config.ts` fails the build in production when neither `API_PROXY_TARGET` nor `NEXT_PUBLIC_API_URL` is set — a missing value must not silently turn every `/api/*` call into a 404.
- **Never point a Preview at the production backend.** A Preview with the production URL has write access to production data (orders, stock, ledgers). If you need working previews, wire a staging backend and database first, then set `API_PROXY_TARGET` for Preview to that staging origin.
- The backend Vercel project has runtime secrets on **Production only**; a backend preview needs its own `DATABASE_URL`, JWT secrets, `USE_NEON`, `NODE_ENV` and `CORS_ORIGIN`.

### Verify the proxy

```bash
# local production build, backend running on :4000
API_PROXY_TARGET=http://localhost:4000 npm run build
API_PROXY_TARGET=http://localhost:4000 npm run start -- --port 3001
npm run smoke:proxy          # login -> me -> refresh -> me; checks host-only cookies

# deployed POS — use a real account, not the seeded demo credentials
SMOKE_BASE_URL=https://gbretail-pos-web.vercel.app \
SMOKE_EMAIL=... SMOKE_PASSWORD=... npm run smoke:proxy
```

`GET /api/health` through the POS origin should return `{"status":"ok","db":"connected"}`.

### Monitoring and rollback

- Uptime check: `GET https://gbretail-pos-web.vercel.app/api/health` — exercises the rewrite and the database.
- If the proxy breaks, roll back the POS deployment on Vercel or set `API_PROXY_TARGET` back to the known-good backend URL and redeploy. Never set `NEXT_PUBLIC_API_URL` to a localhost value on Vercel.
- Working implementations live on `split-backend-proxy` and `cleanup-split-backend` (POS), `split-backend-container` and `cleanup-split-backend` (backend).

## Checks

```bash
npm run typecheck
npm run lint
npm test
npm run test:e2e   # needs a seeded backend on :4000
```
