import { test, expect, type APIRequestContext } from "@playwright/test";

// Assumes the dev backend is seeded (owner1@shop.local / owner123). Owned
// billing flows from the shop-product catalog: the POST body must carry the
// shop-product id, never the legacy product id, and FEFO is chosen server-side.
const API = process.env.PLAYWRIGHT_API_URL || "http://localhost:4000";

type ShopProductRow = {
  id: string;
  isEnabled: boolean;
  stockQuantity: number;
  shopPrice: number | null;
  masterProduct: { name: string; is_loose: boolean };
};

type BatchRow = {
  id: string;
  shopProductId: string;
  expiryDate: string | null;
  receivedAt: string;
};

type PostedOrder = { items: Record<string, unknown>[] };
type OrderLine = {
  shopProductId?: string | null;
  shopProductBatchId?: string | null;
  name?: string;
};

async function ownerToken(request: APIRequestContext): Promise<string> {
  const login = await request.post(`${API}/api/auth/login`, {
    data: { email: "owner1@shop.local", password: "owner123" },
  });
  expect(login.ok()).toBeTruthy();
  return ((await login.json()) as { accessToken: string }).accessToken;
}

test("cash bill posts shopProductId (no legacy productId) with server-side FEFO batch", async ({ page, request }) => {
  const token = await ownerToken(request);
  const headers = { Authorization: `Bearer ${token}` };

  const catalogResponse = await request.get(`${API}/api/shop-products?limit=200`, { headers });
  expect(catalogResponse.ok()).toBeTruthy();
  const catalog = (await catalogResponse.json()) as { shopProducts: ShopProductRow[] };
  const product = catalog.shopProducts.find(
    (p) => p.isEnabled && p.stockQuantity > 1 && !p.masterProduct.is_loose && (p.shopPrice ?? 0) > 0
  );
  if (!product) throw new Error("Seeded catalog has no billable shop product");

  const batchesResponse = await request.get(
    `${API}/api/shop-products/batches?shopProductId=${encodeURIComponent(product.id)}&activeOnly=1`,
    { headers }
  );
  expect(batchesResponse.ok()).toBeTruthy();
  const batches = ((await batchesResponse.json()) as { batches: BatchRow[] }).batches;
  expect(batches.length).toBeGreaterThan(0);
  const expiryTime = (b: BatchRow) => (b.expiryDate ? new Date(b.expiryDate).getTime() : Number.POSITIVE_INFINITY);
  const fefoBatch = [...batches].sort(
    (a, b) => expiryTime(a) - expiryTime(b) || new Date(a.receivedAt).getTime() - new Date(b.receivedAt).getTime()
  )[0];
  if (!fefoBatch) throw new Error("Seeded shop product has no active batch");

  const posts: PostedOrder[] = [];
  const created: OrderLine[][] = [];
  await page.route("**/api/orders", async (route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }
    posts.push(route.request().postDataJSON() as PostedOrder);
    const response = await route.fetch();
    const json = (await response.json()) as { order?: { items: OrderLine[] } };
    if (json.order) created.push(json.order.items);
    await route.fulfill({ response });
  });

  // POS login via UI
  await page.goto("/login");
  await page.getByPlaceholder("owner1@shop.local").fill("owner1@shop.local");
  await page.getByPlaceholder("••••••••").fill("owner123");
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 15_000 });

  // Select a catalog product through the F2 spotlight palette.
  await page.getByRole("button", { name: /search products/i }).click();
  await page.getByPlaceholder(/scan barcode or type/i).fill(product.masterProduct.name);
  const option = page.getByRole("option").filter({ hasText: product.masterProduct.name }).first();
  await expect(option).toBeVisible({ timeout: 15_000 });
  await option.click();
  await expect(page.locator('button[title="Pay (F9)"]')).toContainText("Pay ₹");

  // Pay cash, then inspect the request the browser actually sent.
  await page.locator('button[title="Pay (F9)"]').click();
  await page.getByRole("button", { name: /Cash Payment/ }).click();
  await expect.poll(() => posts.length, { timeout: 15_000 }).toBe(1);

  const posted = posts[0]!;
  const line = posted.items.find((it) => it["name"] === product.masterProduct.name) ?? posted.items[0];
  expect(line).toBeTruthy();
  expect(line!["shopProductId"]).toBe(product.id);
  expect(line!).not.toHaveProperty("productId");
  expect(line!).not.toHaveProperty("batchId");
  // FEFO selection is the server's job; the client never guesses a batch id.
  expect(line!).not.toHaveProperty("shopProductBatchId");

  await expect(page.getByRole("dialog")).toBeHidden({ timeout: 15_000 });
  expect(created).toHaveLength(1);
  const orderLine = created[0]!.find((it) => it.shopProductId === product.id);
  expect(orderLine?.shopProductBatchId).toBe(fefoBatch.id);
});
