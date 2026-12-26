import { NextRequest, NextResponse } from "next/server";
import { createHash, randomUUID } from "node:crypto";
import { requireCompanyAuth } from "@/lib/export/auth";
import { activityToRow, mapFacility } from "@/services/carbon/mappers";
import { MAX_HUB_ROWS, validateHubBatch, hubRecordKey } from "@/lib/data-hub";
import type { EmissionActivity } from "@/types/carbon";

type LegacyKey=Pick<EmissionActivity,"period"|"facilityId"|"scope"|"category"|"source"|"method">;
const hash=(s:string)=>createHash("sha256").update(s).digest("hex");

/** Authenticated posting, no simulated sync, no client-side database fallback and no upsert. */
export async function POST(request:NextRequest){
 const auth=await requireCompanyAuth();if(!auth.ok)return auth.response;
 const {supabase,companyId,userId,role}=auth.ctx;
 if(!["admin","manager","member"].includes(role))return NextResponse.json({error:"Your workspace role cannot post inventory activities."},{status:403});
 let body:Record<string,unknown>;
 try{const raw=await request.text();if(raw.length>1024*1024)return NextResponse.json({error:"Batch payload is too large."},{status:413});const parsed:unknown=JSON.parse(raw);if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))throw new Error();body=parsed as Record<string,unknown>;}catch{return NextResponse.json({error:"Invalid request payload."},{status:400});}
 if(body.confirmed!==true||!Array.isArray(body.rows)||!body.rows.length||body.rows.length>MAX_HUB_ROWS||!["manual","spreadsheet"].includes(String(body.mode))||(body.mode==="manual"&&body.rows.length!==1))return NextResponse.json({error:"Explicit confirmation and a valid activity batch are required."},{status:400});
 const mode=body.mode as "manual"|"spreadsheet";
 // Resolve the facility from the member's company, never from untrusted facility metadata.
 const ids=[...new Set(body.rows.map((r:unknown)=>r&&typeof r==="object"&&"facility_id" in r&&typeof r.facility_id==="string"?r.facility_id.trim().slice(0,200):"").filter(Boolean))];
 if(!ids.length)return NextResponse.json({error:"Registered facility IDs are required."},{status:400});
 const {data:facilityData,error:facilityError}=await supabase.from("facilities").select("*").eq("company_id",companyId).in("id",ids);
 if(facilityError)return NextResponse.json({error:"Could not validate workspace facilities."},{status:503});
 const facilities=(facilityData??[]).map(mapFacility);
 const initial=validateHubBatch(body.rows,facilities,[],1);
 if(initial.some(r=>r.errors.length))return NextResponse.json({error:"Validation failed; no records posted.",rows:initial.filter(r=>r.errors.length).map(r=>({row:r.row,errors:r.errors}))},{status:400});
 const periods=[...new Set(initial.map(r=>r.draft.period))];
 const legacy:LegacyKey[]=[];
 // Check legacy IDs as well as deterministic new IDs; fail closed if the scope is too large to check.
 const pageSize=500;
 for(let offset=0;offset<=10000;offset+=pageSize){
   const {data,error}=await supabase.from("emission_activities").select("id,period,facility_id,scope,category,source,method").eq("company_id",companyId).in("period",periods).order("id").range(offset,offset+pageSize-1);
   if(error)return NextResponse.json({error:"Could not check existing inventory records; nothing posted."},{status:503});
   for(const r of data??[])legacy.push({period:String(r.period),facilityId:String(r.facility_id),scope:r.scope as EmissionActivity["scope"],category:String(r.category),source:String(r.source),method:r.method as EmissionActivity["method"]});
   if((data??[]).length<pageSize)break;
   if(offset===10000)return NextResponse.json({error:"Too many existing records for a single duplicate check. Split the upload into smaller reporting periods."},{status:409});
 }
 const validated=validateHubBatch(body.rows,facilities,legacy,1);
 const conflicts=validated.filter(r=>r.errors.length);
 if(conflicts.length)return NextResponse.json({error:"Duplicate or invalid activities; no records posted.",rows:conflicts.map(r=>({row:r.row,errors:r.errors}))},{status:409});
 const batchId=randomUUID(),at=new Date().toISOString(),fileName=typeof body.fileName==="string"?body.fileName.slice(0,200):undefined;
 const activities=validated.map(r=>{
   const a=r.activity!;
   const id="hub-"+hash(companyId+"|"+hubRecordKey(a));
   const emissionFactorId="hub-factor-"+hash(JSON.stringify([a.emissionFactorSource,a.emissionFactorValue,a.emissionFactorUnit,a.emissionFactorYear,a.method])).slice(0,32);
   return {...a,id,emissionFactorId,metadata:{dataHub:{batchId,enteredBy:userId,postedAt:at,mode,fileName:mode==="spreadsheet"?fileName:undefined,recordNumber:r.row,qualityNotAssessed:r.draft.quality_score==="",uncertaintyNotAssessed:r.draft.uncertainty_pct===""}}} satisfies EmissionActivity;
 });
 // One SQL insert statement: on conflict the entire batch fails, and it never overwrites a row.
 const {error:insertError}=await supabase.from("emission_activities").insert(activities.map(a=>activityToRow(a,companyId)));
 if(insertError)return NextResponse.json({error:insertError.code==="23505"?"A matching activity was posted concurrently or already exists. No new records were inserted.":"Inventory write failed. No batch confirmation was received."},{status:insertError.code==="23505"?409:503});
 return NextResponse.json({ok:true,count:activities.length,ids:activities.map(a=>a.id),batchId},{status:201});
}
