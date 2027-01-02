import { test, expect } from "@playwright/test";
import { PREVIEW_ROUTES, releaseForPath } from "../src/lib/release-status";

test("every public preview has the same release theme, status and synthetic-data notice",async({page})=>{
  for(const path of Object.keys(PREVIEW_ROUTES)){
    await page.goto(path);
    const status=page.locator("[data-page-release]");
    await expect(status).toHaveAttribute("data-page-release",releaseForPath(path).status);
    await expect(page.locator(".qlim-release-shell")).toHaveCount(1);
    await expect(page.getByText(/Read-only preview · illustrative data only/)).toBeVisible();
  }
});

test("overview roadmap, beta connector page and safe manual alternative render at mobile width",async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto("/preview-dashboard");
 await expect(page.getByRole("region",{name:"Features in beta testing"})).toBeVisible();
 await page.getByRole("link",{name:/Live ERP connectors/}).click();
 await expect(page).toHaveURL(/preview-dashboard\/connected-systems$/);
 await expect(page.locator("[data-page-release]")).toHaveAttribute("data-page-release","beta-testing");
 await expect(page.getByRole("heading",{name:"Live connectors are not implemented yet"})).toBeVisible();
 await expect(page.getByRole("button",{name:"Import exported data"})).toBeVisible();
 // This preview must never offer credential entry or a simulated live sync.
 await expect(page.getByRole("textbox",{name:/password|api key|credential/i})).toHaveCount(0);
 await page.getByRole("button",{name:"Import exported data"}).click();
 await expect(page.getByRole("button",{name:/Post validated batch/})).toHaveCount(0);
 await expect(page.getByText(/Read-only preview · illustrative data only/)).toBeVisible();
});
