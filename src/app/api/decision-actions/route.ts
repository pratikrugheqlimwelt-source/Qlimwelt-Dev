import { NextRequest, NextResponse } from "next/server";
import { requireCompanyAuth } from "@/lib/export/auth";
import { mapInitiative } from "@/services/carbon/mappers";
import { mapDecisionAction, normalizeDraft, sameOutcome, todayUtc, validateActionDraft, type ActionDraft } from "@/lib/decision-actions";

export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
const canEdit=(role:string)=>["admin","manager","member"].includes(role);
const canReview=(role:string)=>["admin","manager"].includes(role);

export async function GET(){
 try{
  const auth=await requireCompanyAuth();if(!auth.ok)return auth.response;
  const {supabase,companyId,role}=auth.ctx;
  async function read(table:string,order:string){
   const records:Record<string,unknown>[]=[];
   for(let offset=0;offset<=10000;offset+=500){
    const {data,error}=await supabase.from(table).select("*").eq("company_id",companyId).order(order).range(offset,offset+499);
    if(error||!data)throw new Error("Could not read records.");
    records.push(...data as Record<string,unknown>[]);
    if(records.length>10000)throw new Error("Exceeds record limit.");
    if(data.length<500)return records;
   }
   throw new Error("Exceeds record limit.");
  }
  const initiatives=(await read("reduction_initiatives","id")).map(mapInitiative);
  try{
   const actions=(await read("decision_actions","initiative_id")).map(mapDecisionAction);
   return reply({available:true,initiatives,actions,canEdit:canEdit(role),canReview:canReview(role)});
  }catch{
   return reply({available:false,initiatives,actions:[],canEdit:false,canReview:false,error:"Action tracking storage is unavailable. Ask your administrator to check the Phase 9 migration and permissions."});
  }
 }catch{return reply({error:"Unable to read workspace initiatives."},503);}
}
export async function POST(request:NextRequest){
 try{
  const auth=await requireCompanyAuth();if(!auth.ok)return auth.response;
  const {supabase,companyId,role}=auth.ctx;
  if(!canEdit(role))return reply({error:"Your workspace role cannot edit actions."},403);
  let body:Record<string,unknown>;
  try{const raw=await request.text();if(raw.length>24000)return reply({error:"Request too large."},413);const parsed:unknown=JSON.parse(raw);if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))throw new Error();body=parsed as Record<string,unknown>;}catch{return reply({error:"Invalid request."},400);}
  const id=body.initiativeId,revision=body.revision,operation=body.operation;
  if(typeof id!=="string"||!id.trim()||id.length>200||typeof revision!=="number"||!Number.isInteger(revision)||revision<0||revision>2147483646||!["save","review"].includes(String(operation)))return reply({error:"Invalid initiative, revision or operation."},400);
  if(operation==="review"&&!canReview(role))return reply({error:"Only a workspace manager or admin may mark an outcome reviewed."},403);
  if(operation==="review"&&body.confirmed!==true)return reply({error:"Confirm that the evidence and comparable costs were checked."},400);
  const {data:initiative,error:initiativeError}=await supabase.from("reduction_initiatives").select("id").eq("company_id",companyId).eq("id",id).maybeSingle();
  if(initiativeError)return reply({error:"Could not validate initiative."},503);
  if(!initiative)return reply({error:"Initiative not found in this workspace."},404);
  const {data:existing,error:readError}=await supabase.from("decision_actions").select("*").eq("company_id",companyId).eq("initiative_id",id).maybeSingle();
  if(readError)return reply({error:"Action storage is unavailable. No change saved."},503);
  const current=existing?mapDecisionAction(existing as Record<string,unknown>):null;
  if((current?.revision??0)!==revision)return reply({error:"This action has changed. Reload it before saving again."},409);
  let fields:Record<string,unknown>;
  if(operation==="review"){
   if(!current?.outcome)return reply({error:"Record a measurement and evidence reference before reviewing it."},400);
   if(current.reviewed)return reply({action:current});
   fields={outcome_reviewed:true};
  }else{
   const errors=validateActionDraft(body.draft,todayUtc());if(errors.length)return reply({error:errors.join(" ")},400);
   const d=normalizeDraft(body.draft as ActionDraft),o=d.outcome;
   fields={owner_name:d.owner,due_date:d.dueDate,progress_pct:d.progress,notes:d.notes,measurement_start:o?.start??null,measurement_end:o?.end??null,baseline_cost_eur:o?.baseline??null,actual_cost_eur:o?.actual??null,evidence_ref:o?.evidence??null,outcome_reviewed:!!current?.reviewed&&sameOutcome(current.outcome,o)};
  }
  const query=current
   ? supabase.from("decision_actions").update(fields).eq("company_id",companyId).eq("initiative_id",id).eq("revision",revision).select("*").maybeSingle()
   : supabase.from("decision_actions").insert({...fields,company_id:companyId,initiative_id:id}).select("*").single();
  const {data,error}=await query;
  if(error)return reply({error:error.code==="23505"?"Another user already created this action. Reload before saving.":"Could not confirm the action write."},error.code==="23505"?409:503);
  if(!data)return reply({error:"The action was updated concurrently. Reload it before editing."},409);
  return reply({action:mapDecisionAction(data as Record<string,unknown>)});
 }catch{return reply({error:"Unable to confirm the requested action change."},503);}
}
