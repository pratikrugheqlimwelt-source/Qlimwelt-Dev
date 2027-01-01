import { test, expect, type BrowserContext } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { randomUUID } from "node:crypto";
import { PDFDocument } from "pdf-lib";
test.describe.configure({ mode: "serial" });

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


test("real compliance evidence persistence, role and tenant isolation, PDF and chosen deletion", async ({ browser }) => {
  const admin = await browser.newContext(), viewer = await browser.newContext(), member = await browser.newContext(), outsider = await browser.newContext();
  try {
    await Promise.all([session(admin,"admin"),session(viewer,"viewer"),session(member,"member"),session(outsider,"outsider")]);
    const source = Buffer.from("invoice,quantity\nQA-2027,45\n");
    const multipart = { framework: "CSRD", file: { name: "=qa-invoice.csv", mimeType: "text/csv", buffer: source } };
    expect((await viewer.request.post("/api/compliance/evidence", { multipart })).status()).toBe(403);
    const uploaded = await admin.request.post("/api/compliance/evidence", { multipart });
    expect(uploaded.status(), await uploaded.text()).toBe(201);
    const row = (await uploaded.json()).evidence;
    expect(row).toMatchObject({ name: "=qa-invoice.csv", framework: "CSRD", verified: "pending", canDelete: true });
    expect(row.id).toBeTruthy();
    const listing = await admin.request.get("/api/compliance/evidence");
    expect(listing.status()).toBe(200);
    expect((await listing.json()).evidence.some((r: {id:string}) => r.id === row.id)).toBe(true);
    const download = await viewer.request.get(row.fileUrl);
    expect(download.status()).toBe(200);
    expect(await download.body()).toEqual(source);
    expect((await outsider.request.get(row.fileUrl)).status()).toBe(404);
    expect((await outsider.request.get("/api/compliance/evidence")).status()).toBe(200);
    expect((await (await outsider.request.get("/api/compliance/evidence")).json()).evidence).toHaveLength(0);
    expect((await (await admin.request.get("/api/evidence")).json()).files.some((r:{id:string}) => r.id === row.id)).toBe(false);
    const csv = await admin.request.get("/api/compliance/evidence?format=csv");
    expect(csv.status()).toBe(200);
    expect(await csv.text()).toContain("'=qa-invoice.csv");
    const dash = await admin.request.get("/api/compliance");
    expect(dash.status(), await dash.text()).toBe(200);
    expect(await dash.json()).toMatchObject({ workspace: { companyId: tenantA, activityCount: 1 }, evidence: expect.arrayContaining([expect.objectContaining({ id: row.id })]) });
    const page = await admin.newPage();
    await page.goto("/dashboard/compliance");
    await expect(page.getByText(/All workspace records/)).toBeVisible();
    await page.getByRole("tab", { name: "Evidence" }).click();
    await expect(page.getByText("=qa-invoice.csv", { exact: true })).toBeVisible();
    await page.reload();
    await page.getByRole("tab", { name: "Evidence" }).click();
    await expect(page.getByText("=qa-invoice.csv", { exact: true })).toBeVisible();
    for (const name of ["csrd","esrs","ghg","cdp","investor","audit"]) {
      const report = await admin.request.post("/api/report/generate",{data:{templateId:name}});
      expect(report.status(), await report.text()).toBe(200);
      expect(report.headers()["content-type"]).toContain("application/pdf");
      const bytes = await report.body();
      expect(bytes.subarray(0,5).toString()).toBe("%PDF-");
      expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
    }
    expect((await viewer.request.delete("/api/compliance/evidence",{data:{id:row.id,confirm:true}})).status()).toBe(403);
    expect((await member.request.delete("/api/compliance/evidence",{data:{id:row.id,confirm:true}})).status()).toBe(403);
    expect((await outsider.request.delete("/api/compliance/evidence",{data:{id:row.id,confirm:true}})).status()).toBe(404);
    expect((await admin.request.delete("/api/compliance/evidence",{data:{id:row.id}})).status()).toBe(400);
    const removed = await admin.request.delete("/api/compliance/evidence",{data:{id:row.id,confirm:true}});
    expect(removed.status(), await removed.text()).toBe(200);
    expect((await admin.request.get(row.fileUrl)).status()).toBe(404);
    expect((await (await admin.request.get("/api/compliance/evidence")).json()).evidence).toHaveLength(0);
  } finally { await Promise.all([admin.close(),viewer.close(),member.close(),outsider.close()]); }
});

test("independent review decisions persist, reject stale or forged writes, and survive document deletion", async ({ browser, request }) => {
  const admin=await browser.newContext(), manager=await browser.newContext(), member=await browser.newContext(), viewer=await browser.newContext(), outsider=await browser.newContext();
  const reviewUrl="/api/compliance/evidence/reviews";
  try {
    await Promise.all([session(admin,"admin"),session(manager,"manager"),session(member,"member"),session(viewer,"viewer"),session(outsider,"outsider")]);
    const file=await admin.request.post("/api/compliance/evidence",{multipart:{framework:"CSRD",file:{name:"review-fixture.csv",mimeType:"text/csv",buffer:Buffer.from("meter,value\nA,5\n")}}});
    expect(file.status(),await file.text()).toBe(201);
    const id=(await file.json()).evidence.id;
    const payload={id,decision:"verified",note:"QA verified source document",previousReviewId:null};
    expect((await request.post(reviewUrl,{data:payload})).status()).toBe(401);
    expect((await member.request.post(reviewUrl,{data:payload})).status()).toBe(403);
    expect((await viewer.request.post(reviewUrl,{data:payload})).status()).toBe(403);
    expect((await admin.request.post(reviewUrl,{data:payload})).status()).toBe(403);
    expect((await outsider.request.post(reviewUrl,{data:payload})).status()).toBe(404);
    const page=await manager.newPage();
    await page.goto("/dashboard/compliance");
    await expect(page.getByText(/All workspace records/)).toBeVisible();
    await page.getByRole("tab",{name:"Evidence"}).click();
    await page.getByRole("button",{name:"Review",exact:true}).click();
    await page.getByLabel("Decision",{exact:true}).selectOption("verified");
    await page.getByLabel(/Review note/).fill(payload.note);
    await page.getByRole("button",{name:"Record review"}).click();
    await expect(page.getByText("Review recorded",{exact:true})).toBeVisible();
    const list=await manager.request.get("/api/compliance/evidence");
    expect(list.status(),await list.text()).toBe(200);
    const first=(await list.json()).evidence.find((r:{id:string})=>r.id===id);
    expect(first).toMatchObject({verified:"verified",latestReview:{decision:"verified",note:payload.note},canReview:true});
    const firstId=first.latestReview.id;
    expect((await manager.request.post(reviewUrl,{data:payload})).status()).toBe(409);
    const reject=await manager.request.post(reviewUrl,{data:{...payload,decision:"rejected",note:"Correction: incomplete period",previousReviewId:firstId}});
    expect(reject.status(),await reject.text()).toBe(201);
    const second=(await reject.json()).review.id;
    expect((await manager.request.post(reviewUrl,{data:{...payload,previousReviewId:firstId}})).status()).toBe(409);
    const reopen=await manager.request.post(reviewUrl,{data:{...payload,decision:"pending",note:"Awaiting corrected evidence",previousReviewId:second}});
    expect(reopen.status(),await reopen.text()).toBe(201);
    const history=await viewer.request.get(reviewUrl+"?id="+id);
    expect(history.status()).toBe(200);
    expect((await history.json()).events.map((r:{decision:string})=>r.decision)).toEqual(["pending","rejected","verified"]);
    expect((await (await outsider.request.get(reviewUrl+"?id="+id)).json()).events).toHaveLength(0);
    const csv=await admin.request.get("/api/compliance/evidence?format=csv");
    expect(await csv.text()).toContain("Awaiting corrected evidence");
    // Direct PostgREST checks, not just route-level permissions.
    const direct= createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
    ok(await direct.auth.signInWithPassword({email:emails.manager,password}));
    const query=ok(await direct.from("evidence_review_events").select("id,reviewer_id,decision").eq("company_id",tenantA).eq("evidence_id",id));
    expect(query.data).toHaveLength(3);
    if(!query.data)throw new Error("Missing review rows despite successful database query");
    expect((await direct.from("evidence_review_events").update({note:"tampered"}).eq("id",firstId)).error).not.toBeNull();
    expect((await direct.from("evidence_review_events").delete().eq("id",firstId)).error).not.toBeNull();
    const forged=await direct.from("evidence_review_events").insert({company_id:tenantA,evidence_id:id,decision:"verified",note:"Forged timestamp",reviewer_id:query.data[0].reviewer_id,created_at:"2000-01-01T00:00:00Z",previous_review_id:(await reopen.json()).review.id});
    expect(forged.error).not.toBeNull();
    ok(await direct.auth.signOut({scope:"local"}));
    ok(await direct.auth.signInWithPassword({email:emails.member,password}));
    expect((await direct.from("evidence_review_events").insert({company_id:tenantA,evidence_id:id,decision:"verified",note:"Member cannot approve",previous_review_id:(await reopen.json()).review.id})).error).not.toBeNull();
    ok(await direct.auth.signOut({scope:"local"}));
    ok(await direct.auth.signInWithPassword({email:emails.outsider,password}));
    expect(ok(await direct.from("evidence_review_events").select("id").eq("company_id",tenantA)).data).toHaveLength(0);
    ok(await direct.auth.signOut({scope:"local"}));
    const removed=await admin.request.delete("/api/compliance/evidence",{data:{id,confirm:true}});
    expect(removed.status(),await removed.text()).toBe(200);
    expect((await admin.request.get("/api/compliance/evidence?download="+id)).status()).toBe(404);
    expect((await (await viewer.request.get(reviewUrl+"?id="+id)).json()).events).toHaveLength(3);
    // The direct REST client signs out only its own session; the browser must remain authenticated.
    expect((await manager.request.get(reviewUrl+"?id="+id)).status()).toBe(200);
    expect((await manager.request.post(reviewUrl,{data:{...payload,previousReviewId:(await reopen.json()).review.id}})).status()).toBe(404);
  } finally {await Promise.all([admin.close(),manager.close(),member.close(),viewer.close(),outsider.close()]);}
});

test("legacy placeholders return authenticated reference data or an explicit unavailable error", async ({ browser, request }) => {
  for (const route of ["frameworks","audit-log","regulations","compliance","compliance/evidence"]) expect((await request.get("/api/"+route)).status()).toBe(401);
  const admin = await browser.newContext(), viewer = await browser.newContext();
  try {
    await Promise.all([session(admin,"admin"),session(viewer,"viewer")]);
    for (const route of ["connect","test-connection","sync"]) {
      expect((await request.post("/api/"+route,{data:{}})).status()).toBe(401);
      const res = await admin.request.post("/api/"+route,{data:{connectorId:"sap"}});
      expect(res.status()).toBe(409);
      expect(await res.json()).toMatchObject({code:"CONNECTOR_NOT_LIVE"});
    }
    const frameworks = await admin.request.get("/api/frameworks");
    expect(frameworks.status()).toBe(200);
    expect((await frameworks.json()).frameworks.every((r:{status:string})=>r.status==="not_assessed")).toBe(true);
    expect(await (await admin.request.get("/api/regulations")).json()).toMatchObject({available:false,regulations:[]});
    expect((await viewer.request.post("/api/company-api-keys",{data:{name:"denied"}})).status()).toBe(403);
    expect((await admin.request.post("/api/company-api-keys",{data:{action:"revoke",keyId:"11111111-0000-4000-8000-111111111111"}})).status()).toBe(404);
  } finally { await Promise.all([admin.close(),viewer.close()]); }
});

test("exports include all 1010 persisted activities and protect spreadsheet strings", async ({ browser }) => {
  guard();
  const service = createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const rows = Array.from({length:1010},(_,i)=>({
    id:"ci-paged-"+String(i).padStart(4,"0"), company_id:tenantA, period:"2026-11", facility_id:"ci-a", country:"DE",
    business_unit_id:"bu-ops", scope:"scope1", category:"Stationary combustion", source:i===0?"=1+1":"QA record",
    activity_value:1000, emission_factor_value:1, activity_unit:"kWh",
  }));
  for(let i=0;i<rows.length;i+=250) ok(await service.from("emission_activities").insert(rows.slice(i,i+250)));
  const ctx = await browser.newContext();
  try {
    await session(ctx,"admin");
    const act = await ctx.request.get("/api/export/activities?format=json&period=2026-11");
    expect(act.status(), await act.text()).toBe(200);
    expect((await act.json()).activities).toHaveLength(1010);
    const summary = await ctx.request.get("/api/export/summary?format=json&period=2026-11");
    expect(summary.status(), await summary.text()).toBe(200);
    expect(await summary.json()).toMatchObject({activityCount:1010,totalTCO2e:1010});
    const report = await ctx.request.get("/api/export/report?format=json&type=ghg&period=2026-11");
    expect(report.status(), await report.text()).toBe(200);
    const csv = await ctx.request.get("/api/export/activities?format=csv&period=2026-11");
    expect(csv.status()).toBe(200);
    expect(await csv.text()).toContain("'=1+1");
  } finally { await ctx.close(); }
});
