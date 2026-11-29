import { test, expect } from "@playwright/test";

const OWNER = { email: "owner1@shop.local", password: "owner123" };
const RAW_EXCEPTION = "P2014: foreign key constraint failed on `orders.shopId`";
const SAFE_MESSAGE = "Something went wrong on our side. Try again.";

test("a raw server exception renders as a categorised message with retry", async ({ page }) => {
  await page.goto("/login");
  await page.getByPlaceholder("owner1@shop.local").fill(OWNER.email);
  await page.getByPlaceholder("••••••••").fill(OWNER.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 15_000 });

  await page.route("**/api/orders?**", async (route) => {
    await route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ error: RAW_EXCEPTION, code: "DB_WRITE_FAILED" }),
    });
  });

  await page.goto("/orders");

  await expect(page.getByText(SAFE_MESSAGE)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/P2014|foreign key/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /retry/i })).toBeVisible();
});
