import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import vm from "node:vm";

// Runs actual TypeScript handlers, with in-memory Supabase and renderer doubles.
// No network, account creation, or persistent writes.
const context = vm.createContext({ URL, Request, Response, FormData, File, Blob, crypto, console });
class NextResponse extends Response { static json(data, init) { return Response.json(data, init); } }
const synthetic = exports => new vm.SyntheticModule(Object.keys(exports), function () {
  for (const [k,v] of Object.entries(exports)) this.setExport(k,v);
}, { context });
const src = path => new vm.SourceTextModule(stripTypeScriptTypes(readFileSync(path,"utf8")), { context });
const companyId = "11111111-1111-1111-1111-111111111111", other = "22222222-2222-2222-2222-222222222222";
const userId = "user-test"; let scenario = {}, role = "admin", rows = [], objects = new Map(), tests = 0;
const check = async (name, fn) => { await fn(); tests++; console.log("PASS", name); };
const makeId = () => crypto.randomUUID();
const bucket = {
  async upload(path, file, opts) {
    assert.ok(path.startsWith(companyId + "/compliance/")); assert.equal(opts.upsert,false);
    if(scenario.storageFail) return {error: true};
    objects.set(path,new Blob([file])); return {error:null};
  },
  async remove(paths) { paths.forEach(p=>objects.delete(p)); return {error:null}; },
  async download(path) { return { data: objects.get(path), error: !objects.has(path) }; }
};
const supabase = {
  storage: { from(name) { assert.equal(name,"evidence"); return bucket; } },
  from(table) {
    if(table==="evidence_review_events") {
      const q={select(){return q;},eq(){return q;},order(){return q;},async range(){return scenario.reviewMissing?{error:{code:"PGRST205"}}:scenario.reviewFail?{error:{code:"XX000"}}:{data:[]};}};return q;
    }
    assert.equal(table,"evidence_files");
    let filters = [], pending;
    const q = {
      select(){return q;}, eq(k,v){filters.push(r=>r[k]===v);return q;},
      is(k,v){return q.eq(k,v);}, like(k,v){filters.push(r=>r[k].startsWith(v.slice(0,-1)));return q;},
      order(){return q;}, insert(r){pending=r;return q;},
      async single(){if(scenario.metadataFail)return {error:true}; const row={...pending,id:makeId(),created_at:"2027-01-01T00:00:00Z"};rows.push(row);return {data:row};},
      async maybeSingle(){return {data:rows.find(r=>filters.every(f=>f(r)))??null,error:scenario.readFail};},
      async range(a,b){return scenario.readFail?{error:true}:{data:rows.filter(r=>filters.every(f=>f(r))).slice(a,b+1)};}
    }; return q;
  }
};
const auth = synthetic({
  requireCompanyAuth: async () => scenario.unauth ? {ok:false,response:NextResponse.json({error:"Unauthorized"},{status:401})} : {ok:true,ctx:{supabase,companyId,userId,role}},
  toCsv: rows=>rows.map(r=>r.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(",")).join("\n")
});
const next = synthetic({NextResponse});
const evidence=src("src/lib/compliance/evidence-upload.ts");
const reviews=src("src/lib/compliance/evidence-reviews.ts");
const engine=src("src/lib/calculations/engine.ts");
const live=src("src/lib/compliance/live-readiness.ts");
const workspace=synthetic({loadComplianceWorkspace:async()=>{if(scenario.readFail)throw Error("read");return {dashboard:{workspace:{containsSampleData:false},evidence:[],overview:{overallCompliance:0,openIssues:3}},activities:[],companyName:"QA workspace — Müller"};}});
const calls=[];
const pdf=synthetic({StandardFonts:{Helvetica:"normal",HelveticaBold:"bold"},rgb:()=>null,PDFDocument:{create:async()=>({embedFont:async()=>({getCharacterSet:()=>Array.from({length:95},(_,i)=>i+32).concat([0x2014,0x00fc]),widthOfTextAtSize:(s,n)=>s.length*n*.45}),addPage:()=>({drawRectangle(){},drawLine(){},drawText(s){calls.push(s);}}),save:async()=>new TextEncoder().encode("%PDF-test-double")})}});
const api=src("src/app/api/compliance/route.ts"), report=src("src/app/api/report/generate/route.ts");
const linker=spec=>({"next/server":next,"@/lib/export/auth":auth,"@/lib/compliance/evidence-reviews":reviews,"@/lib/calculations/engine":engine,"@/lib/compliance/workspace":workspace,"pdf-lib":pdf}[spec]??(()=>{throw Error("Unknown "+spec)})());
for(const m of [evidence,live,api,report]){await m.link(linker);await m.evaluate();}
const ns=evidence.namespace;
const base="https://staging.invalid/api/compliance/evidence";
const upload=(name="report.csv",size=5,framework="CSRD")=>{const form=new FormData();form.append("file",new File([new Uint8Array(size)],name));form.append("framework",framework);return ns.handleComplianceEvidenceUpload(new Request(base,{method:"POST",body:form}));};
const get=(q="")=>ns.handleComplianceEvidenceGet(new Request(base+q));
await check("unauthenticated list/upload/dashboard/report",async()=>{scenario.unauth=true;for(const r of [await get(),await upload(),await api.namespace.GET(new Request(base)),await report.namespace.POST(new Request(base,{method:"POST",body:"{}"}))])assert.equal(r.status,401);scenario={};});
await check("viewer denied upload",async()=>{role="viewer";assert.equal((await upload()).status,403);role="admin";});
await check("empty file rejected",async()=>assert.equal((await upload("a.csv",0)).status,400));
await check("oversize file rejected",async()=>assert.equal((await upload("a.csv",4*1024*1024+1)).status,413));
await check("extension and framework validated",async()=>{assert.equal((await upload("a.html")).status,400);assert.equal((await upload("a.constructor")).status,400);assert.equal((await upload("a.csv",5,"../x")).status,400);});
await check("storage failure cannot succeed",async()=>{scenario.storageFail=true;assert.equal((await upload()).status,503);assert.equal(rows.length,0);scenario={};});
await check("metadata failure compensates storage",async()=>{scenario.metadataFail=true;assert.equal((await upload()).status,503);assert.equal(objects.size,0);scenario={};});
let uploaded;
await check("successful file persisted with metadata",async()=>{let r=await upload("=formula.csv");assert.equal(r.status,201);uploaded=(await r.json()).evidence;assert.equal(uploaded.verified,"pending");assert.equal(rows.length,1);assert.equal(objects.size,1);});
const foreign={...rows[0],id:makeId(),company_id:other,storage_path:other+"/compliance/CSRD/foreign.csv"};
rows.push(foreign,{...rows[0],id:makeId(),activity_id:"activity",storage_path:companyId+"/activity/x.csv"});
await check("reload returns only own compliance metadata",async()=>{let list=(await(await get()).json()).evidence;assert.equal(list.length,1);assert.equal(list[0].id,uploaded.id);});
await check("download returns saved exact bytes",async()=>{let r=await get("?download="+uploaded.id);assert.equal(r.status,200);assert.equal(r.headers.get("content-type"),"application/octet-stream");assert.equal((await r.arrayBuffer()).byteLength,5);});
await check("cross-tenant and malformed download IDs blocked",async()=>{assert.equal((await get("?download="+foreign.id)).status,404);assert.equal((await get("?download=bad")).status,400);});
await check("CSV formula injection neutralized",async()=>{const csv=await(await get("?format=csv")).text();assert.ok(csv.includes("'=formula.csv"));assert.ok(!csv.includes("foreign"));});
await check("unconfigured review schema does not fabricate a decision",async()=>{scenario.reviewMissing=true;const json=await(await get()).json();assert.equal(json.reviewAvailable,false);assert.equal(json.evidence[0].verified,"pending");assert.equal(json.evidence[0].canReview,false);scenario={};});
await check("review read error fails closed",async()=>{scenario.reviewFail=true;assert.equal((await get()).status,503);scenario={};});
const review=(body)=>reviews.namespace.reviewEvidence(new Request(base+"/reviews",{method:"POST",body:JSON.stringify(body)}));
await check("member cannot review and own upload cannot be reviewed",async()=>{role="member";assert.equal((await review({id:uploaded.id,decision:"verified",note:"test note",previousReviewId:null})).status,403);role="admin";assert.equal((await review({id:uploaded.id,decision:"verified",note:"test note",previousReviewId:null})).status,403);});
await check("invalid review note and version rejected",async()=>{assert.equal((await review({id:uploaded.id,decision:"verified",note:"x",previousReviewId:null})).status,400);assert.equal((await review({id:uploaded.id,decision:"verified",note:"valid note"})).status,400);});
await check("read failure cannot produce fake success",async()=>{scenario.readFail=true;assert.equal((await get()).status,503);assert.equal((await api.namespace.GET(new Request(base))).status,503);scenario={};});
const seed={overview:{overallCompliance:88,openIssues:12,upcomingDeadlines:3},frameworks:[{requirements:[],completion:88,status:"on_track"}],progressChecklist:[],evidence:[{id:"seed"}],auditLog:[{}],regulations:[{}],exports:[]};
await check("empty inventory has zero readiness and evidence warning, no demo rows",async()=>{const d=live.namespace.mergeComplianceWithLive(seed,[]);assert.equal(d.overview.overallCompliance,0);assert.equal(d.validation.items[3].status,"warn");assert.equal(d.evidence.length,0);assert.equal(d.auditLog.length,0);assert.equal(d.frameworks[0].status,"not_assessed");});
await check("actual recorded zero emissions earns scope presence only",async()=>{const a={scope:"scope1",activityValue:0,emissionFactorValue:1,conversionFactor:1,gwp:1,dataQualityScore:100,evidenceStatus:"verified",method:"activity_based"};const d=live.namespace.mergeComplianceWithLive(seed,[a]);assert.equal(d.overview.overallCompliance,77);assert.equal(d.validation.items[0].status,"pass");assert.equal(d.validation.items[1].status,"warn");});
const post=body=>report.namespace.POST(new Request(base,{method:"POST",body:JSON.stringify(body)}));
await check("unknown report template rejected",async()=>assert.equal((await post({templateId:"unknown"})).status,400));
await check("report failure returns no false job",async()=>{scenario.readFail=true;assert.equal((await post({templateId:"csrd"})).status,503);scenario={};});
await check("all six reports return renderer bytes, correct MIME and no fake queue",async()=>{for(const key of ["csrd","esrs","ghg","cdp","investor","audit"]){const r=await post({templateId:"exp-"+key});assert.equal(r.status,200);assert.equal(r.headers.get("content-type"),"application/pdf");assert.equal(await r.text(),"%PDF-test-double");}assert.ok(calls.some(l=>l.includes("Not an audited disclosure")));assert.ok(calls.includes("No records"));assert.ok(calls.includes("QA workspace — Müller"));});
console.log(tests+" source-level scenarios passed (database/storage/PDF renderer doubles).");
