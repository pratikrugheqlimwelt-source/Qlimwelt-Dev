import { test, expect, type BrowserContext } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { randomUUID } from "node:crypto";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
const key = process.env.PHASE10_LOCAL_SERVICE_KEY || "";
const tenantA = "b2000000-0000-4000-8000-000000000001";
const tenantB = "b2000000-0000-4000-8000-000000000002";
const password = randomUUID() + "Aa!1";
const roles = ["admin", "member", "viewer", "manager", "outsider"] as const;
type Person = typeof roles[number];
const emails = Object.fromEntries(roles.map(role => [role, "phase10-" + role + "@example.com"])) as Record<Person, string>;

function guard() {
  if (process.env.CI !== "true" || process.env.PHASE10_ISOLATED_RUN !== "1" ||
      url !== "http://127.0.0.1:54321" && url !== "http://localhost:54321" || !anon || !key) {
    throw new Error("Refusing to run synthetic Auth/database fixtures outside disposable CI.");
  }
}
function ok<T extends { error: { message: string } | null }>(result: T): T {
  if (result.error) throw new Error(result.error.message);
  return result;
}
async function session(context: BrowserContext, person: Person) {
  const jar = new Map<string, string>();
  const auth = createServerClient(url, anon, {
    cookies: {
      getAll: () => Array.from(jar, ([name, value]) => ({ name, value })),
      setAll: values => { for (const { name, value } of values) {
        if (value) jar.set(name, value); else jar.delete(name);
      } },
    },
  });
  const login = ok(await auth.auth.signInWithPassword({ email: emails[person], password }));
  expect(login.data.session).not.toBeNull();
  expect(ok(await auth.auth.getUser()).data.user?.email).toBe(emails[person]);
  expect(jar.size).toBeGreaterThan(0);
  await context.addCookies(Array.from(jar, ([name, value]) => ({
    name, value, url: "http://127.0.0.1:3000", sameSite: "Lax" as const,
  })));
}

test.beforeAll(async () => {
  guard();
  const service = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  ok(await service.from("companies").insert([
    { id: tenantA, name: "Phase 10 Fixture Alpha", headquarters_country: "DE" },
    { id: tenantB, name: "Phase 10 Fixture Beta", headquarters_country: "DE" },
  ]));
  for (const person of roles) {
    const created = ok(await service.auth.admin.createUser({
      email: emails[person], password, email_confirm: true, user_metadata: { full_name: "Fixture " + person },
    }));
    const id = created.data.user?.id;
    if (!id) throw new Error("Fixture Auth user missing");
    ok(await service.from("profiles").update({ onboarding_completed: true }).eq("id", id));
    ok(await service.from("company_members").insert({
      user_id: id, company_id: person === "outsider" ? tenantB : tenantA,
      role: person === "outsider" ? "admin" : person,
    }));
  }
  ok(await service.from("company_settings").insert([{ company_id: tenantA, reporting_year: 2026 }, { company_id: tenantB, reporting_year: 2026 }]));
  ok(await service.from("facilities").insert([
    { id: "ci-a", company_id: tenantA, name: "Alpha factory", country: "DE" },
    { id: "ci-b", company_id: tenantB, name: "Beta factory", country: "DE" },
  ]));
  ok(await service.from("reduction_initiatives").insert([
    { id: "ci-plan-a", company_id: tenantA, name: "Alpha efficiency plan", category: "Energy", annual_financial_saving: 13000, annual_operating_cost: 655 },
    { id: "ci-plan-b", company_id: tenantB, name: "Beta confidential plan", category: "Energy", annual_financial_saving: 98765, annual_operating_cost: 0 },
  ]));
  ok(await service.from("emission_activities").insert([
    { id: "ci-activity-a", company_id: tenantA, period: "2026-06", facility_id: "ci-a", country: "DE", business_unit_id: "bu-ops", scope: "scope1", category: "Stationary combustion", activity_value: 23000, emission_factor_value: 1, activity_unit: "kWh" },
    { id: "ci-activity-b", company_id: tenantB, period: "2026-06", facility_id: "ci-b", country: "DE", business_unit_id: "bu-ops", scope: "scope1", category: "Stationary combustion", activity_value: 88000, emission_factor_value: 1, activity_unit: "kWh" },
  ]));
});

test("anonymous workspace cannot access protected dashboard or readiness", async ({ page }) => {
  const res = await page.request.get("/api/workspace-readiness");
  expect(res.status()).toBe(401);
  await page.goto("/dashboard/overview");
  await expect(page).toHaveURL(/\/login\?redirect=/);
});

test("real session displays persisted tenant-specific savings and emissions", async ({ browser }) => {
  const context = await browser.newContext();
  try {
    await session(context, "admin");
    const ready = await context.request.get("/api/workspace-readiness");
    expect(ready.status()).toBe(200);
    expect(await ready.json()).toMatchObject({ ready: true, role: "admin" });
    const page = await context.newPage();
    await page.goto("/dashboard/overview");
    await expect(page.getByRole("heading", { name: "Business overview" })).toBeVisible();
    await expect(page.getByText("€12,345", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("23 tCO₂e", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("Beta confidential plan", { exact: true })).toHaveCount(0);
    await page.reload();
    await expect(page.getByText("€12,345", { exact: true }).first()).toBeVisible();
  } finally { await context.close(); }
  const second = await browser.newContext();
  try {
    await session(second, "outsider");
    const page = await second.newPage();
    await page.goto("/dashboard/overview");
    await expect(page.getByText("€98,765", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("88 tCO₂e", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("Alpha efficiency plan", { exact: true })).toHaveCount(0);
  } finally { await second.close(); }
});

test("member action persists, viewer cannot edit, manager reviews, tenants cannot cross-write", async ({ browser }) => {
  const member = await browser.newContext();
  const viewer = await browser.newContext();
  const manager = await browser.newContext();
  try {
    await session(member, "member");
    await session(viewer, "viewer");
    await session(manager, "manager");
    const payload = { initiativeId: "ci-plan-a", revision: 0, operation: "save", draft: {
      owner: "Synthetic owner", dueDate: null, progress: 35, notes: "CI fixture",
      outcome: { start: "2025-01-01", end: "2025-01-31", baseline: 100, actual: 80, evidence: "synthetic evidence" },
    } };
    expect((await viewer.request.post("/api/decision-actions", { data: payload })).status()).toBe(403);
    expect((await member.request.post("/api/decision-actions", { data: { ...payload, initiativeId: "ci-plan-b" } })).status()).toBe(404);
    const saved = await member.request.post("/api/decision-actions", { data: payload });
    expect(saved.status()).toBe(200);
    expect(await saved.json()).toMatchObject({ action: { revision: 1, progress: 35, reviewed: false } });
    expect((await member.request.post("/api/decision-actions", { data: payload })).status()).toBe(409);
    const review = { initiativeId: "ci-plan-a", revision: 1, operation: "review", confirmed: true };
    expect((await member.request.post("/api/decision-actions", { data: review })).status()).toBe(403);
    const reviewed = await manager.request.post("/api/decision-actions", { data: review });
    expect(reviewed.status()).toBe(200);
    expect(await reviewed.json()).toMatchObject({ action: { revision: 2, reviewed: true } });
    const read = await viewer.request.get("/api/decision-actions");
    expect(read.status()).toBe(200);
    expect(await read.json()).toMatchObject({ available: true, canEdit: false, canReview: false, actions: [{ initiativeId: "ci-plan-a", revision: 2, reviewed: true }] });
  } finally { await Promise.all([member.close(), viewer.close(), manager.close()]); }
});
