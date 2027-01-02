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
    await page.getByRole("link", { name: "Opportunities Beta", exact: true }).click();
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

  test("supplier preview filters and compares without mutation controls", async ({ page }) => {
    await page.goto("/preview-dashboard");
    await page.getByRole("link", { name: "Suppliers Beta", exact: true }).click();
    await expect(page).toHaveURL(/\/preview-dashboard\/suppliers$/);
    await expect(page.getByRole("heading", { name: "Supplier intelligence" })).toBeVisible();
    await expect(page.getByText("€92,000", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Show suppliers needing review" }).click();
    await expect(page.getByRole("rowheader", { name: /Sample steel supplier/ })).toBeVisible();
    await expect(page.getByRole("rowheader", { name: /Sample assembly supplier/ })).toHaveCount(0);
    await page.getByRole("checkbox", { name: "Compare Sample steel supplier", exact: true }).check();
    await page.getByRole("checkbox", { name: "Compare Sample aluminium supplier", exact: true }).check();
    await expect(page.getByRole("heading", { name: "Supplier comparison" })).toBeVisible();
    await page.getByRole("button", { name: "Details for Sample steel supplier", exact: true }).click();
    await expect(page.getByText("Posting to the emissions inventory requires sign-in.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Add to inventory" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Add supplier" })).toHaveCount(0);
    await page.getByRole("button", { name: "Clear comparison" }).click();
    await expect(page.getByRole("heading", { name: "Supplier comparison" })).toHaveCount(0);
  });

  test("energy preview separates electricity methods and models cost without writes", async ({ page }) => {
    await page.goto("/preview-dashboard");
    await page.getByRole("link", {name:"Energy & resources",exact:true}).click();
    await expect(page).toHaveURL(/\/preview-dashboard\/resources$/);
    await expect(page.getByRole("heading", {name:"Energy & resource intelligence"})).toBeVisible();
    await expect(page.getByText("€61,500", {exact:true})).toBeVisible();
    await expect(page.getByText("5,457 MWh", {exact:true})).toBeVisible();
    await page.getByLabel("Assumed electricity tariff (€/kWh)", {exact:true}).fill("0.10");
    await expect(page.getByText("€545,700", {exact:true})).toBeVisible();
    await page.getByLabel("Electricity accounting method").selectOption("market_based");
    await expect(page.getByText("No valid electricity quantities match these filters.")).toBeVisible();
    await page.getByLabel("Electricity accounting method").selectOption("location_based");
    await page.getByRole("button", {name:"Fleet",exact:true}).click();
    await expect(page.getByRole("rowheader", {name:/Sample electric van/})).toBeVisible();
    await page.getByRole("button", {name:"Details for DEMO-02"}).click();
    await expect(page.getByText("Posting to inventory requires sign-in.")).toBeVisible();
    await expect(page.getByRole("button", {name:"Add to inventory"})).toHaveCount(0);
  });

  test("risk preview prioritizes record reviews without mutation controls", async ({ page }) => {
    await page.goto("/preview-dashboard");
    await page.getByRole("link", {name:"Risk monitor Beta",exact:true}).click();
    await expect(page).toHaveURL(/\/preview-dashboard\/risk-monitor$/);
    await expect(page.getByRole("heading", {name:"Risk intelligence"})).toBeVisible();
    await expect(page.getByText("Review indicators — not predicted business risk")).toBeVisible();
    await page.getByRole("button", {name:/Check first.*Input, factor/}).click();
    await expect(page.getByRole("rowheader", {name:/Illustrative heat factor without source/})).toBeVisible();
    await expect(page.getByRole("rowheader", {name:/Illustrative historical gas factor/})).toHaveCount(0);
    await page.getByRole("button", {name:"Details for Illustrative heat factor without source 2026-06"}).click();
    await expect(page.getByText("Correcting a record requires sign-in.")).toBeVisible();
    await expect(page.getByRole("button", {name:"Correct record",exact:true})).toHaveCount(0);
    await page.getByRole("button", {name:"Supplier records",exact:true}).click();
    await expect(page.getByRole("rowheader", {name:/Sample steel supplier/})).toBeVisible();
    await expect(page.getByRole("rowheader", {name:/Sample assembly supplier/})).toHaveCount(0);
    await page.getByRole("button", {name:"Details for Sample steel supplier"}).click();
    await expect(page.getByText("Correcting supplier data requires sign-in.")).toBeVisible();
    await expect(page.getByRole("link", {name:"Open Supplier Intelligence"})).toHaveAttribute("href","/preview-dashboard/suppliers");
  });

  test("carbon preview keeps methods separate and exports the exact selected ledger", async ({ page }) => {
    await page.goto("/preview-dashboard");
    await page.getByRole("link", {name:"Carbon & reporting",exact:true}).click();
    await expect(page).toHaveURL(/\/preview-dashboard\/carbon-reporting$/);
    await expect(page.getByRole("heading", {name:"Carbon & reporting"})).toBeVisible();
    await expect(page.getByText("1,284 tCO₂e",{exact:true})).toBeVisible();
    await page.getByLabel("Scope 2 accounting basis").selectOption("market_based");
    await expect(page.getByText(/48 Scope 2 records use other methods/)).toBeVisible();
    await expect(page.getByText("128.4 tCO₂e",{exact:true}).first()).toBeVisible();
    await page.getByLabel("Scope 2 accounting basis").selectOption("location_based");
    await page.getByRole("button",{name:"Inventory ledger",exact:true}).click();
    await page.getByLabel("Search inventory").fill("Illustrative heat factor without source");
    await expect(page.getByRole("rowheader",{name:/Illustrative heat factor without source/})).toBeVisible();
    await page.getByRole("button",{name:"Reports & exports",exact:true}).click();
    await expect(page.getByText("Illustrative demo — not company data")).toBeVisible();
    const download=page.waitForEvent("download");
    await page.getByRole("button",{name:"Download inventory CSV"}).click();
    expect((await download).suggestedFilename()).toBe("qlimwelt-demo-carbon-all-years-location-based-inventory.csv");
    await expect(page.getByRole("link",{name:"Add activity data"})).toHaveCount(0);
  });

  test("Data Hub preview validates manual and spreadsheet samples without posting", async ({ page }) => {
    await page.goto("/preview-dashboard");
    await page.getByRole("link", {name:"Data Hub",exact:true}).click();
    await expect(page).toHaveURL(/\/preview-dashboard\/data-hub$/);
    await expect(page.getByRole("heading",{name:"Data Hub",exact:true})).toBeVisible();
    await page.getByRole("button",{name:"Load example activity"}).click();
    await page.getByRole("button",{name:"Review activity",exact:true}).click();
    await expect(page.getByText("Activity ready for review",{exact:true})).toBeVisible();
    await expect(page.getByText("Posting requires an authenticated workspace.")).toBeVisible();
    await expect(page.getByRole("button",{name:"Post activity",exact:true})).toHaveCount(0);
    await page.getByRole("button",{name:/Spreadsheet import/}).click();
    await page.getByRole("button",{name:/Load sample spreadsheet/}).click();
    await expect(page.getByRole("rowheader",{name:/Illustrative invalid quantity E-103/})).toBeVisible();
    await expect(page.getByText("Quantity must be a non-negative decimal (dot separator).")).toBeVisible();
    await expect(page.getByRole("button",{name:"Post validated batch"})).toHaveCount(0);
    await page.getByRole("button",{name:/Connections/}).click();
    await expect(page.getByRole("heading",{name:"Live connectors are not implemented yet"})).toBeVisible();
  });

  test("action tracker previews owners, deadlines and reviewed outcomes without writes", async ({ page }) => {
    await page.goto("/preview-dashboard");
    await page.getByRole("link",{name:"Actions",exact:true}).click();
    await expect(page).toHaveURL(/\/preview-dashboard\/action-plans$/);
    await expect(page.getByRole("heading",{name:"Action management"})).toBeVisible();
    await expect(page.getByText(/Read-only demonstration. All owners/)).toBeVisible();
    await page.getByRole("button",{name:/Review material purchasing/}).click();
    await expect(page.getByText("€3,500.00",{exact:true})).toBeVisible();
    await expect(page.getByText("Workspace outcome reviewed",{exact:true})).toBeVisible();
    await expect(page.getByLabel("Responsible person or team")).toBeDisabled();
    await expect(page.getByRole("button",{name:"Save action",exact:true})).toHaveCount(0);
    await page.getByLabel("Filter",{exact:true}).selectOption("unassigned");
    await expect(page.getByRole("button",{name:/Consolidate regional shipments/})).toBeVisible();
    await expect(page.getByRole("button",{name:/Review material purchasing/})).toHaveCount(0);
  });

  test("QAI preview supports traceable savings and rejects unsupported forecasts", async ({ page }) => {
    await page.goto("/preview-dashboard/qai");
    await expect(page.getByRole("heading",{name:"QAI Decision Intelligence"})).toBeVisible();
    await page.getByRole("button",{name:"Where could we save money?"}).click();
    await expect(page.getByRole("heading",{name:"Where you could save"})).toBeVisible();
    await expect(page.getByText("€184,500",{exact:true})).toBeVisible();
    await page.getByRole("textbox",{name:"Question",exact:true}).fill("Forecast actual costs");
    await page.getByRole("button",{name:"Ask",exact:true}).click();
    await expect(page.getByRole("heading",{name:"This question needs a different method"})).toBeVisible();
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
