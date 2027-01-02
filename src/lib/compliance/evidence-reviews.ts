import { NextResponse } from "next/server";
import type { ComplianceEvidence, EvidenceReviewEvent, EvidenceVerification } from "@/types/compliance";
import type { ExportAuthContext } from "@/lib/export/auth";
import { requireCompanyAuth } from "@/lib/export/auth";
const TABLE = "evidence_review_events";
const FIELDS = "id,evidence_id,document_name,reviewer_id,decision,note,created_at";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DECISIONS = ["verified", "rejected", "pending"] as const;
const noStore = { "Cache-Control": "private, no-store" };
const fail = (message: string, status: number) => NextResponse.json({error:message},{status,headers:noStore});
type ReviewRow = { id:string; evidence_id:string; document_name:string; reviewer_id:string|null; decision:EvidenceVerification; note:string; created_at:string };
const missingSchema = (error: {code?:string}|null) => error?.code === "42P01" || error?.code === "PGRST205";
function event(row:ReviewRow,ctx:ExportAuthContext):EvidenceReviewEvent {
  return {id:row.id,evidenceId:row.evidence_id,documentName:row.document_name,decision:row.decision,note:row.note,
    reviewer:row.reviewer_id===ctx.userId?"You":row.reviewer_id?"Workspace reviewer ("+row.reviewer_id.slice(0,8)+")":"Former workspace reviewer",createdAt:row.created_at};
}
export async function listReviewEvents(ctx:ExportAuthContext) {
  const rows:ReviewRow[]=[];
  for(let offset=0;offset<=5000;offset+=500){
    const {data,error}=await ctx.supabase.from(TABLE).select(FIELDS).eq("company_id",ctx.companyId)
      .order("created_at",{ascending:false}).order("id",{ascending:false}).range(offset,offset+499);
    if(missingSchema(error)) return {available:false,events:[] as EvidenceReviewEvent[]};
    if(error||!data) throw new Error("Evidence review history unavailable.");
    rows.push(...data as ReviewRow[]);
    if(rows.length>5000)throw new Error("Review history exceeds the supported 5,000-event limit.");
    if(data.length<500)break;
  }
  return {available:true,events:rows.map(r=>event(r,ctx))};
}
export function enrichEvidence(rows:ComplianceEvidence[],reviews:Awaited<ReturnType<typeof listReviewEvents>>) {
  const latest = new Map<string,EvidenceReviewEvent>();
  for(const item of reviews.events)if(!latest.has(item.evidenceId))latest.set(item.evidenceId,item);
  return rows.map(row=>{
    const last=latest.get(row.id);
    return {...row,verified:last?.decision??("pending" as const),latestReview:last,canReview:reviews.available&&!!row.canReview};
  });
}
export async function reviewEvidence(request:Request){
  const auth=await requireCompanyAuth();if(!auth.ok)return auth.response;
  const ctx=auth.ctx;
  if(!["manager","admin"].includes(ctx.role))return fail("Only administrators and managers may review evidence.",403);
  const body=await request.json().catch(()=>null);
  const note=typeof body?.note==="string"?body.note.trim():"";
  if(typeof body?.id!=="string"||!UUID.test(body.id)||!DECISIONS.includes(body.decision)||note.length<3||note.length>500||
    !(body.previousReviewId===null||(typeof body.previousReviewId==="string"&&UUID.test(body.previousReviewId))))return fail("Document, decision, current review version and 3–500 character note required.",400);
  try{
    const {data:file,error:fileError}=await ctx.supabase.from("evidence_files").select("id,uploaded_by,storage_path")
      .eq("company_id",ctx.companyId).eq("id",body.id).is("activity_id",null)
      .like("storage_path",ctx.companyId+"/compliance/%").maybeSingle();
    if(fileError)return fail("Evidence lookup failed.",503);
    if(!file)return fail("Evidence not found.",404);
    if(file.uploaded_by===ctx.userId)return fail("A different manager or administrator must review your upload.",403);
    const {data,error}=await ctx.supabase.from(TABLE).insert({
      company_id:ctx.companyId,evidence_id:body.id,decision:body.decision,note,previous_review_id:body.previousReviewId
    }).select(FIELDS).single();
    if(missingSchema(error))return fail("Review history is not configured in this database.",503);
    if(error?.code==="40001"||error?.code==="23505")return fail("Another review was recorded. Refresh before submitting again.",409);
    if(error?.code==="42501")return fail("Review not permitted.",403);
    if(error||!data)return fail("Review not confirmed.",503);
    return NextResponse.json({ok:true,review:event(data as ReviewRow,ctx)},{status:201,headers:noStore});
  }catch{return fail("Review not confirmed.",503);}
}
export async function getReviewHistory(request:Request){
  const auth=await requireCompanyAuth();if(!auth.ok)return auth.response;
  const id=new URL(request.url).searchParams.get("id");
  if(id!==null&&!UUID.test(id))return fail("Invalid evidence ID.",400);
  try{
    const reviews=await listReviewEvents(auth.ctx);
    if(!reviews.available)return fail("Review history is not configured in this database.",503);
    // History remains workspace-scoped after a document is deleted.
    const events=id?reviews.events.filter(e=>e.evidenceId===id):reviews.events;
    return NextResponse.json({source:"workspace",events},{headers:noStore});
  }catch{return fail("Evidence review history unavailable.",503);}
}
