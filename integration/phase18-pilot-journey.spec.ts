import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { randomUUID } from "node:crypto";
import { PDFDocument } from "pdf-lib";
import type { EmissionActivity } from "../src/types/carbon";

const url=process.env.NEXT_PUBLIC_SUPABASE_URL||"";
const anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY||"";
const key=process.env.PHASE10_LOCAL_SERVICE_KEY||"";
const base="http://127.0.0.1:3000";
const period="2026-06";
const password=randomUUID()+"Aa!1";
const pilots=[
 {name:"Phase 18 Synthetic Metalworks",tag:"P18-METAL",area:"3600",employee:"85",qty:[4000,20000,7000],factors:[2.5,0.4,1.5],expected:[10,8,10.5],total:28.5},
 {name:"Phase 18 Synthetic Packaging",tag:"P18-PACK",area:"1850",employee:"42",qty:[8000,100000,3500],factors:[2.5,0.4,2],expected:[20,40,7],total:67},
] as const;
type Pilot={name:string;tag:string;area:string;employee:string;qty:readonly number[];factors:readonly number[];expected:readonly number[];total:number};
function guard(){
 if(process.env.CI!=="true"||process.env.PHASE10_ISOLATED_RUN!=="1"||!["http://127.0.0.1:54321","http://localhost:54321"].includes(url)||!anon||!key)throw new Error("Phase 18 synthetic fixtures are forbidden outside the disposable CI database.");
}
function ok<T extends {error:{message:string}|null}>(r:T):T {if(r.error)throw new Error(r.error.message);return r;}
async function newIdentity(context:BrowserContext,p:Pilot){
 const service=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const email=p.tag.toLowerCase()+"-"+randomUUID().slice(0,8)+"@example.com";
 const created=ok(await service.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{full_name:p.tag+" Operator"}}));
 const user=created.data.user;if(!user)throw Error("No created user");
 const jar=new Map<string,string>();
 const auth=createServerClient(url,anon,{cookies:{getAll:()=>Array.from(jar,([name,value])=>({name,value})),setAll:values=>{for(const {name,value} of values){if(value)jar.set(name,value);else jar.delete(name);}}}});
 expect(ok(await auth.auth.signInWithPassword({email,password})).data.session).not.toBeNull();
 expect(ok(await auth.auth.getUser()).data.user?.id).toBe(user.id);
 expect(ok(await auth.from("company_members").select("company_id").eq("user_id",user.id)).data).toHaveLength(0);
 await context.addCookies(Array.from(jar,([name,value])=>({name,value,url:base,sameSite:"Lax" as const})));
 return {auth,userId:user.id,email};
}
async function choose(page:Page,index:number,option:string){await page.getByRole("combobox").nth(index).click();await page.getByRole("option",{name:option,exact:true}).click();}
async function onboard(page:Page,p:Pilot,email:string){
 console.log("START onboarding",p.tag);
 await page.goto("/onboarding");
 await expect(page.getByRole("heading",{name:"Personal details"})).toBeVisible();
 await expect(page.getByLabel("Work email")).toHaveValue(email);
 await page.getByLabel("Full name").fill(p.tag+" Operator");
 await page.getByLabel("Job title").fill("Sustainability manager");
 await page.getByRole("button",{name:"Continue",exact:true}).click();
 console.log(p.tag,"personal details submitted");
 await expect(page.getByRole("heading",{name:"Company details"})).toBeVisible();
 await page.getByLabel("Company name").fill(p.name);
 await choose(page,0,"Manufacturing");
 await choose(page,1,"51 to 250 employees");
 await choose(page,2,"Germany");
 await page.getByLabel("Number of employees").fill(p.employee);
 await page.getByLabel("Number of facilities").fill("1");
 await page.getByRole("button",{name:"Germany",exact:true}).click();
 await page.getByRole("button",{name:"Continue",exact:true}).click();
 console.log(p.tag,"company details submitted");
 await expect(page.getByRole("heading",{name:"Climate maturity"})).toBeVisible();
 await choose(page,0,"We are starting now");
 await page.getByRole("button",{name:"Scope 1",exact:true}).click();
 await page.getByRole("button",{name:"Scope 2",exact:true}).click();
 await page.getByRole("button",{name:"Scope 3",exact:true}).click();
 await page.getByRole("button",{name:"GHG Protocol",exact:true}).click();
 await page.getByRole("button",{name:"Continue",exact:true}).click();
 console.log(p.tag,"climate maturity submitted");
 await expect(page.getByRole("heading",{name:"Your goals with Qlimwelt"})).toBeVisible();
 await page.getByRole("button",{name:"Calculate our carbon footprint",exact:true}).click();
 await page.getByRole("button",{name:"Immediately",exact:true}).click();
 await page.getByRole("button",{name:"Continue",exact:true}).click();
 console.log(p.tag,"goals submitted");
 await expect(page.getByRole("heading",{name:"Review and confirm"})).toBeVisible();
 await page.getByRole("checkbox").check();
 await page.getByRole("button",{name:"Create my workspace"}).click();
 await expect(page).toHaveURL(/\/dashboard\/overview/);
 await expect(page.getByRole("heading",{name:"Business overview"})).toBeVisible();
}
const fields=["period","facility_id","scope","category","source","quantity","unit","factor_kg_co2e_per_unit","factor_source","factor_year","method","estimated","quality_score","uncertainty_pct"] as const;
function rows(p:Pilot,facilityId:string){
 const categories=["Stationary combustion","Purchased electricity","Purchased goods and services"];
 const units=["L","kWh","kg"];
 const methods=["fuel_based","location_based","activity_specific"];
 return categories.map((category,i)=>Object.fromEntries(fields.map((f,j)=>[f,[period,facilityId,"scope"+(i+1),category,p.tag+"-SOURCE-"+(i+1),String(p.qty[i]),units[i],String(p.factors[i]),"Synthetic benchmark only (not a real factor)", "2026",methods[i],"no","90","5"][j]])));
}
function csv(data:ReturnType<typeof rows>){return fields.join(",")+"\n"+data.map(r=>fields.map(f=>r[f]).join(",")).join("\n")+"\n";}
async function journey(context:BrowserContext,p:Pilot){
 const {auth,userId,email}=await newIdentity(context,p);
 const page=await context.newPage();
 await onboard(page,p,email);
 const membership=ok(await auth.from("company_members").select("company_id,role").eq("user_id",userId).single()).data;
 if(!membership)throw Error("No actual company membership");
 expect(membership.role).toBe("admin");
 const companyId=membership.company_id;
 const ready=await context.request.get("/api/workspace-readiness");
 expect(ready.status(),await ready.text()).toBe(200);
 expect(await ready.json()).toMatchObject({ready:true,role:"admin"});
 const empty=await context.request.get("/api/export/summary?format=json");
 expect(empty.status()).toBe(200);
 expect(await empty.json()).toMatchObject({companyId,companyName:p.name,activityCount:0,totalTCO2e:0});
 console.log(p.tag,"onboarding and empty workspace passed");
 await page.goto("/dashboard/resources");
 await expect(page.getByRole("combobox",{name:"Reporting year",exact:true})).toHaveValue("all");
 await expect(page.getByRole("heading",{name:"Energy & resource intelligence"})).toBeVisible();
 await page.getByRole("button",{name:"Add facility",exact:true}).click();
 await page.locator("#fac-name").fill(p.tag+" Factory");
 await page.locator("#fac-country").fill("DE");
 await page.locator("#fac-type").fill("Manufacturing");
 await page.locator("#fac-area").fill(p.area);
 await page.getByRole("button",{name:"Save",exact:true}).click();
 await expect(page.getByRole("row").filter({hasText:p.tag+" Factory"})).toBeVisible();
 const site=ok(await auth.from("facilities").select("id,company_id").eq("company_id",companyId).eq("name",p.tag+" Factory").single()).data;
 if(!site)throw Error("Facility not persisted");
 const data=rows(p,site.id);
 console.log(p.tag,"facility persisted");
 await page.goto("/dashboard/data-collection");
 await expect(page.getByRole("heading",{name:"Data Hub"})).toBeVisible();
 await page.getByRole("button",{name:/Spreadsheet import/}).click();
 await page.locator('input[type="file"]').setInputFiles({name:p.tag+"-invalid.csv",mimeType:"text/csv",buffer:Buffer.from(csv([{...data[0],quantity:"invalid"},...data.slice(1)]))});
 await expect(page.getByText("Validation results",{exact:true})).toBeVisible();
 await expect(page.getByRole("button",{name:"Post validated batch"})).toBeDisabled();
 await page.locator('input[type="file"]').setInputFiles({name:p.tag+".csv",mimeType:"text/csv",buffer:Buffer.from(csv(data))});
 await page.getByLabel(/I reviewed all quantities/).check();
 await page.getByRole("button",{name:"Post validated batch"}).click();
 await expect(page.getByText("3 activity records posted to the inventory.",{exact:true})).toBeVisible();
 const duplicated=await context.request.post("/api/data-hub/activities",{data:{confirmed:true,mode:"spreadsheet",rows:data,fileName:p.tag+".csv"}});
 expect(duplicated.status(),await duplicated.text()).toBe(409);
 const exports=await context.request.get("/api/export/summary?format=json");
 expect(exports.status(),await exports.text()).toBe(200);
 expect(await exports.json()).toMatchObject({companyId,companyName:p.name,activityCount:3,totalTCO2e:p.total,scope1:p.expected[0],scope2:p.expected[1],scope3:p.expected[2]});
 const ledger=await context.request.get("/api/export/activities?format=json");
 expect(ledger.status()).toBe(200);
 const items=(await ledger.json()).activities as {source:string;tCO2e:number;facilityId:string}[];
 expect(items).toHaveLength(3);
 for(let i=0;i<3;i++)expect(items.find(a=>a.source===data[i].source)).toMatchObject({tCO2e:p.expected[i],facilityId:site.id});
 console.log(p.tag,"CSV and exports reconciled");
 await page.goto("/dashboard/climate-intelligence");
 await expect(page.getByRole("heading",{name:"QAI Decision Intelligence"})).toBeVisible();
 await expect(page.getByLabel("Period",{exact:true})).toHaveValue("all");
 await page.getByRole("button",{name:"What is our recorded footprint?"}).click();
 await expect(page.getByRole("heading",{name:"Recorded carbon footprint"})).toBeVisible();
 await expect(page.getByText(p.total+" tCO₂e",{exact:true}).first()).toBeVisible();
 await expect(page.getByText("Loaded workspace records",{exact:true})).toBeVisible();
 console.log(p.tag,"QAI reconciled");
 const upload=await context.request.post("/api/compliance/evidence",{multipart:{framework:"GHG Protocol",file:{name:p.tag+"-support.csv",mimeType:"text/csv",buffer:Buffer.from(csv(data))}}});
 expect(upload.status(),await upload.text()).toBe(201);
 const doc=(await upload.json()).evidence;
 expect(doc.verified).toBe("pending");
 const compliance=await context.request.get("/api/compliance");
 expect(compliance.status(),await compliance.text()).toBe(200);
 expect(await compliance.json()).toMatchObject({workspace:{companyId,activityCount:3},evidence:expect.arrayContaining([expect.objectContaining({id:doc.id})])});
 const report=await context.request.post("/api/report/generate",{data:{templateId:"ghg"}});
 expect(report.status(),await report.text()).toBe(200);
 expect((await PDFDocument.load(await report.body())).getPageCount()).toBeGreaterThan(0);
 console.log("PASS pilot",p.tag,"company",companyId,"scope totals",p.expected.join("/"),"total",p.total,"tCO2e; onboarding + facility + CSV + QAI + evidence + PDF");
 return {companyId,facilityId:site.id,doc,userId,data,auth,page};
}
test("two fresh manufacturing customers onboard, post validated CSV, reconcile Scope 1–3, use QAI, and stay isolated",async({browser} )=>{
 guard();
 test.setTimeout(300_000);
 const a=await browser.newContext(),b=await browser.newContext();
 for(const context of [a,b]){context.setDefaultTimeout(20_000);context.setDefaultNavigationTimeout(30_000);}
 try{
  const first=await journey(a,pilots[0]);
  const second=await journey(b,pilots[1]);
  expect(first.companyId).not.toBe(second.companyId);
  for(const [ctx,own,other] of [[a,first,second],[b,second,first]] as const){
   const ledger=await ctx.request.get("/api/export/activities?format=json");
   expect(ledger.status()).toBe(200);
   expect((await ledger.json()).activities.map((r:{facilityId:string})=>r.facilityId)).toEqual([own.facilityId,own.facilityId,own.facilityId]);
   expect((await ctx.request.get(other.doc.fileUrl)).status()).toBe(404);
   const crossed=await ctx.request.post("/api/data-hub/activities",{data:{confirmed:true,mode:"manual",rows:[{...own.data[0],facility_id:other.facilityId,source:"cross-tenant-denied"}]}});
   expect(crossed.status(),await crossed.text()).toBe(400);
   expect(ok(await own.auth.from("facilities").select("id").eq("company_id",other.companyId)).data).toHaveLength(0);
   expect(ok(await own.auth.from("emission_activities").select("id").eq("company_id",other.companyId)).data).toHaveLength(0);
  }
  console.log("PASS Phase 18 bilateral tenant isolation: attempted cross-company API writes, evidence downloads and direct RLS reads denied.");
  // Insert an alternative factor for the same electricity source only after base reconciliation.
  const market={...first.data[1],method:"market_based",factor_kg_co2e_per_unit:"0.1"};
  const alt=await a.request.post("/api/data-hub/activities",{data:{confirmed:true,mode:"manual",rows:[market]}});
  expect(alt.status(),await alt.text()).toBe(201);
  for(const [basis,total,scope2] of [["location_based",28.5,8],["market_based",22.5,2]] as const){
   const summary=await a.request.get("/api/export/summary?format=json&scope2Basis="+basis);
   expect(summary.status(),await summary.text()).toBe(200);
   expect(await summary.json()).toMatchObject({scope2Basis:basis,scope2,totalTCO2e:total,scope1:10,scope3:10.5,activityCount:3,sourceActivityCount:4,excludedScope2ActivityCount:1});
   const report=await a.request.get("/api/export/report?type=ghg&format=json&scope2Basis="+basis);
   expect(report.status(),await report.text()).toBe(200);
   expect(await report.json()).toMatchObject({scope2Basis:basis,total,scopes:{scope1:10,scope2,scope3:10.5},excludedScope2ActivityCount:1});
   const pdf=await a.request.post("/api/report/generate",{data:{templateId:"ghg",scope2Basis:basis}});
   expect(pdf.status(),await pdf.text()).toBe(200);
   expect((await PDFDocument.load(await pdf.body())).getPageCount()).toBeGreaterThan(0);
  }
  expect((await a.request.get("/api/export/summary?format=json&scope2Basis=both")).status()).toBe(400);
  console.log("PASS separate Scope 2 basis: 28.5 location-based and 22.5 market-based; alternatives never added.");
  await recoveryDrill(browser, b, second);
 }finally{await Promise.allSettled([a.close(),b.close()]);}
});

/** Application-level reconstruction from actual exports, solely in disposable local CI.
 * This deliberately does not claim a point-in-time or full database/auth restore. */
async function recoveryDrill(browser: import("@playwright/test").Browser, sourceContext: BrowserContext, source: Awaited<ReturnType<typeof journey>>) {
 guard();
 const ledger = await sourceContext.request.get("/api/export/activities?format=json");
 expect(ledger.status()).toBe(200);
 const original = (await ledger.json()).activities as (EmissionActivity & {tCO2e:number})[];
 expect(original).toHaveLength(3);
 const sourceFacility = ok(await source.auth.from("facilities").select("name,country,type,floor_area_m2").eq("id",source.facilityId).single()).data;
 if (!sourceFacility) throw Error("No source facility in synthetic tenant");
 const attachment = await sourceContext.request.get(source.doc.fileUrl);
 expect(attachment.status()).toBe(200);
 const binary = await attachment.body();
 expect(binary).toEqual(Buffer.from(csv(source.data)));
 const restored = await browser.newContext();
 restored.setDefaultTimeout(20_000);
 restored.setDefaultNavigationTimeout(30_000);
 try {
  const p: Pilot = {...pilots[1], name:"Phase 19A Reconstructed Synthetic Packaging", tag:"P19A-RECOVERY"};
  const {auth,userId,email} = await newIdentity(restored,p);
  const page = await restored.newPage();
  await onboard(page,p,email);
  const membership = ok(await auth.from("company_members").select("company_id").eq("user_id",userId).single()).data;
  if (!membership) throw Error("No recovery workspace");
  const companyId = membership.company_id;
  expect(companyId).not.toBe(source.companyId);
  await page.goto("/dashboard/resources");
  await page.getByRole("button",{name:"Add facility",exact:true}).click();
  await page.locator("#fac-name").fill(sourceFacility.name);
  await page.locator("#fac-country").fill(sourceFacility.country);
  await page.locator("#fac-type").fill(sourceFacility.type);
  await page.locator("#fac-area").fill(String(sourceFacility.floor_area_m2));
  await page.getByRole("button",{name:"Save",exact:true}).click();
  await expect(page.getByRole("row").filter({hasText:sourceFacility.name})).toBeVisible();
  const facility = ok(await auth.from("facilities").select("id").eq("company_id",companyId).eq("name",sourceFacility.name).single()).data;
  if (!facility) throw Error("No recovered facility");
  expect(facility.id).not.toBe(source.facilityId);
  const reconstructed = original.map(a=>({
   period:a.period,facility_id:facility.id,scope:a.scope,category:a.category,source:a.source,
   quantity:String(a.activityValue),unit:a.activityUnit,factor_kg_co2e_per_unit:String(a.emissionFactorValue),
   factor_source:a.emissionFactorSource,factor_year:String(a.emissionFactorYear),method:a.method,
   estimated:a.isEstimated?"yes":"no",quality_score:String(a.dataQualityScore),uncertainty_pct:String(a.uncertaintyPct),
  }));
  const posted = await restored.request.post("/api/data-hub/activities",{data:{confirmed:true,mode:"spreadsheet",rows:reconstructed,fileName:"reconstructed-synthetic.csv"}});
  expect(posted.status(),await posted.text()).toBe(201);
  expect(await posted.json()).toMatchObject({count:3});
  const summary = await restored.request.get("/api/export/summary?format=json");
  expect(summary.status()).toBe(200);
  expect(await summary.json()).toMatchObject({companyId,activityCount:3,scope1:20,scope2:40,scope3:7,totalTCO2e:67});
  const recoveredLedger = await restored.request.get("/api/export/activities?format=json");
  expect(recoveredLedger.status()).toBe(200);
  const recovered = (await recoveredLedger.json()).activities as (EmissionActivity & {tCO2e:number})[];
  expect(recovered).toHaveLength(3);
  for (const a of original) {
   const match = recovered.find(r=>r.source===a.source);
   expect(match).toMatchObject({period:a.period,scope:a.scope,category:a.category,activityValue:a.activityValue,activityUnit:a.activityUnit,emissionFactorSource:a.emissionFactorSource,emissionFactorValue:a.emissionFactorValue,emissionFactorYear:a.emissionFactorYear,method:a.method,facilityId:facility.id,tCO2e:a.tCO2e});
   expect(match?.id).not.toBe(a.id);
  }
  const upload = await restored.request.post("/api/compliance/evidence",{multipart:{framework:"GHG Protocol",file:{name:"recovered-support.csv",mimeType:"text/csv",buffer:binary}}});
  expect(upload.status(),await upload.text()).toBe(201);
  const doc=(await upload.json()).evidence;
  const download=await restored.request.get(doc.fileUrl);
  expect(download.status()).toBe(200);
  expect(await download.body()).toEqual(binary);
  expect((await restored.request.get(source.doc.fileUrl)).status()).toBe(404);
  expect((await sourceContext.request.get(doc.fileUrl)).status()).toBe(404);
  const unchanged=await sourceContext.request.get("/api/export/summary?format=json");
  expect(await unchanged.json()).toMatchObject({companyId:source.companyId,activityCount:3,totalTCO2e:67});
  expect((await sourceContext.request.get(source.doc.fileUrl)).status()).toBe(200);
  console.log("PASS Phase 19A application reconstruction: 3 exported rows, 67 tCO2e, byte-identical evidence; source intact and tenants isolated.");
 }finally{await restored.close();}
}
