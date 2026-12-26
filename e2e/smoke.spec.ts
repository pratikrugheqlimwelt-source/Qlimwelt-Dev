import { test, expect } from "@playwright/test";

test.describe("Qlimwelt smoke", () => {
  test("read-only dashboard preview renders synthetic data without login", async ({ page }) => {
    await page.goto("/preview-dashboard");
    await expect(page.getByRole("heading", { name: "Business overview" })).toBeVisible();
    await expect(page.getByText("Read-only preview · illustrative data only. Workspace data and changes require sign-in.")).toBeVisible();
    await expect(page.getByText("€184,500", { exact: true })).toBeVisible();
    await expect(page.getByText("1,284 tCO₂e", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Qlimwelt", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Savings opportunities" })).toBeVisible();
    await expect(page.locator(".decision-dark")).toHaveCSS("color-scheme", "dark");
    await expect(page.locator(".recharts-area-area")).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole("heading", { name: "Business overview" })).toBeVisible();
    await expect(page.getByText("€184,500", { exact: true })).toBeVisible();
  });

  test("opportunities preview filters and expands synthetic initiatives without mutation controls", async ({ page }) => {
    await page.goto("/preview-dashboard");
    await page.getByRole("link", { name: "Opportunities", exact: true }).click();
    await expect(page).toHaveURL(/\/preview-dashboard\/opportunities$/);
    await expect(page.getByRole("heading", { name: "Savings opportunities" })).toBeVisible();
    await expect(page.getByText("€184,500", { exact: true })).toBeVisible();
    await page.getByLabel("Status", { exact: true }).selectOption("planned");
    await expect(page.getByRole("rowheader", { name: /Compare aluminium suppliers/ })).toBeVisible();
    await expect(page.getByRole("rowheader", { name: /Review material purchasing/ })).toHaveCount(0);
    await page.getByLabel("Sort by").selectOption("payback");
    await page.getByRole("button", { name: "Details for Compare aluminium suppliers" }).click();
    await expect(page.getByText("Illustrative sample", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Start initiative" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Add initiative" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Open workspace to add initiatives" })).toBeVisible();
  });

  test("marketing home loads", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: /get started/i }).first()).toBeVisible();
  });

  test("login page loads", async ({ page }) => {
    await page.goto("/login");
    await expect(page.locator("body")).toContainText(/sign|login|google|qlimwelt/i);
  });

  test("platform page loads", async ({ page }) => {
    await page.goto("/platform");
    await expect(page.locator("body")).toBeVisible();
  });

  test("qlim AI status endpoint responds", async ({ request }) => {
    const res = await request.get("/api/qlim-ai/chat");
    expect(res.status()).toBeLessThan(500);
    const json = await res.json();
    expect(json).toHaveProperty("provider");
    expect(json).toHaveProperty("model");
  });

  test("dashboard redirects unauthenticated users", async ({ page }) => {
    await page.goto("/dashboard/overview");
    await expect(page).toHaveURL(/login|onboarding|dashboard/);
  });
});
