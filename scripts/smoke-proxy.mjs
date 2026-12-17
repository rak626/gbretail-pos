#!/usr/bin/env node
// Same-origin proxy smoke test: login -> me -> refresh -> me through ONE origin.
// This is the path production uses (browser -> POS /api/* -> backend container).
//
//   node scripts/smoke-proxy.mjs
//   SMOKE_BASE_URL=https://gbretail-pos-web.vercel.app \
//     SMOKE_EMAIL=... SMOKE_PASSWORD=... node scripts/smoke-proxy.mjs

const base = (process.env.SMOKE_BASE_URL || "http://localhost:3001").replace(/\/$/, "");
const email = process.env.SMOKE_EMAIL || "owner1@shop.local";
const password = process.env.SMOKE_PASSWORD || "owner123";
const isLoopback = /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(base);

if (!isLoopback && (!process.env.SMOKE_EMAIL || !process.env.SMOKE_PASSWORD)) {
  console.error("Refusing seeded demo credentials against a deployed origin. Set SMOKE_EMAIL and SMOKE_PASSWORD.");
  process.exit(1);
}

let failures = 0;
function expect(condition, message) {
  if (!condition) throw new Error(message);
}
function check(label, fn) {
  try {
    fn();
    console.log(`  ok   ${label}`);
  } catch (err) {
    failures += 1;
    console.error(`  FAIL ${label}: ${err instanceof Error ? err.message : String(err)}`);
  }
}
function valueOf(header, name) {
  const pair = header.split(";")[0].trim();
  const eq = pair.indexOf("=");
  return eq > 0 && pair.slice(0, eq) === name ? pair.slice(eq + 1) : null;
}
function cookieOf(headers, name) {
  return headers.find((h) => valueOf(h, name) !== null);
}
function assertHostOnly(header, name) {
  expect(header, `missing ${name} cookie`);
  expect(/HttpOnly/i.test(header), `${name} is not HttpOnly`);
  expect(/Path=\//i.test(header), `${name} has no Path=/`);
  expect(!/Domain=/i.test(header), `${name} must be host-only (no Domain attribute)`);
  if (base.startsWith("https://")) expect(/Secure/i.test(header), `${name} is not Secure over https`);
  return valueOf(header, name);
}
async function call(path, { method = "GET", cookies = [], body } = {}) {
  const headers = {};
  if (cookies.length) headers.cookie = cookies.join("; ");
  if (body) headers["content-type"] = "application/json";
  const res = await fetch(`${base}${path}`, {
    method,
    headers,
    redirect: "manual",
    body: body ? JSON.stringify(body) : undefined,
  });
  return {
    status: res.status,
    json: await res.json().catch(() => ({})),
    setCookies: typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [],
  };
}

console.log(`Proxy smoke: ${base}`);
const login = await call("/api/auth/login", { method: "POST", body: { email, password } });
const loginRefresh = cookieOf(login.setCookies, "refreshToken");
const loginAccess = cookieOf(login.setCookies, "accessToken");
check("login returns 200", () => expect(login.status === 200, `got ${login.status}: ${JSON.stringify(login.json)}`));
check("login sets host-only accessToken + refreshToken", () => {
  assertHostOnly(loginRefresh, "refreshToken");
  assertHostOnly(loginAccess, "accessToken");
});
if (login.status !== 200 || !loginRefresh || !loginAccess) {
  console.error("Login failed; aborting remaining checks.");
  process.exit(1);
}

const refreshValue = valueOf(loginRefresh, "refreshToken");
const jar1 = [`refreshToken=${refreshValue}`, `accessToken=${valueOf(loginAccess, "accessToken")}`];

const me1 = await call("/api/auth/me", { cookies: jar1 });
check("/api/auth/me accepts cookies set through the proxy", () => expect(me1.status === 200, `got ${me1.status}`));
check("/api/auth/me returns the logged-in user", () =>
  expect(me1.json.user?.email === email, `expected ${email}, got ${me1.json.user?.email}`)
);

const refreshed = await call("/api/auth/refresh", { method: "POST", cookies: [`refreshToken=${refreshValue}`] });
const newRefresh = cookieOf(refreshed.setCookies, "refreshToken");
const newAccess = cookieOf(refreshed.setCookies, "accessToken");
check("cookie-only refresh returns 200", () => expect(refreshed.status === 200, `got ${refreshed.status}: ${JSON.stringify(refreshed.json)}`));
check("refresh rotates the refresh cookie (host-only)", () => {
  assertHostOnly(newRefresh, "refreshToken");
  expect(valueOf(newRefresh, "refreshToken") !== refreshValue, "refresh token did not rotate");
});
check("refresh sets a new host-only access cookie", () => assertHostOnly(newAccess, "accessToken"));
if (refreshed.status !== 200 || !newRefresh || !newAccess) {
  console.error("Refresh failed; aborting remaining checks.");
  process.exit(1);
}

const jar2 = [`refreshToken=${valueOf(newRefresh, "refreshToken")}`, `accessToken=${valueOf(newAccess, "accessToken")}`];
const me2 = await call("/api/auth/me", { cookies: jar2 });
check("/api/auth/me accepts rotated cookies", () => expect(me2.status === 200, `got ${me2.status}: ${JSON.stringify(me2.json)}`));

if (failures) {
  console.error(`\n${failures} check(s) failed.`);
  process.exit(1);
}
console.log("\nProxy smoke passed.");
