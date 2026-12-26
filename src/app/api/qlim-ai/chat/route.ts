import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireCompanyAuth } from "@/lib/export/auth";
import { buildQaiAnswer, classifyQaiQuestion, defaultQaiSelection, qaiAnswerText } from "@/lib/qai-decision";
import { mapActivity, mapFacility, mapSupplier, mapInitiative } from "@/services/carbon/mappers";

const status={configured:true,provider:"qlimwelt-rules",model:"decision-intelligence-v1",tunedFor:"Recorded business decisions; no external LLM"};
const bodySchema=z.object({
  messages:z.array(z.object({role:z.enum(["user","assistant"]),content:z.string().min(1).max(4000)})).min(1).max(24),
  locale:z.enum(["en","de"]).optional(),
  selection:z.object({year:z.string().regex(/^(all|\d{4})$/),facilityId:z.string().min(1).max(100),basis:z.enum(["location_based","market_based","other"])}).optional(),
});
const reply=(content:string)=>NextResponse.json({...status,message:{role:"assistant",content}}, {headers:{"Cache-Control":"no-store"}});
export async function GET(){return NextResponse.json(status,{headers:{"Cache-Control":"no-store"}});}

export async function POST(request:NextRequest){
  let json:unknown;
  try{json=await request.json();}catch{return NextResponse.json({error:"Invalid JSON body."},{status:400});}
  const parsed=bodySchema.safeParse(json);
  if(!parsed.success)return NextResponse.json({error:"Invalid messages payload."},{status:400});
  const question=parsed.data.messages.slice().reverse().find(m=>m.role==="user")?.content;
  if(!question)return NextResponse.json({error:"A question is required."},{status:400});
  const de=parsed.data.locale==="de";
  try{
    const auth=await requireCompanyAuth();
    if(!auth.ok){
      if(auth.response.status===401)return reply(de?"Keine Arbeitsbereichsdaten verfügbar. Melden Sie sich an oder öffnen Sie die öffentliche QAI-Beispielvorschau.":"No workspace records are available without sign-in. Sign in or open the public QAI sample preview.");
      return auth.response;
    }
    const {supabase,companyId}=auth.ctx;
    // Page company-scoped records rather than silently truncating the workspace.
    // Fail closed on an error or configured limit: never calculate from an unknown partial inventory.
    async function rows(table:string){
      const result:Record<string,unknown>[]=[];
      for(let offset=0;offset<=10000;offset+=500){
        const {data,error}=await supabase.from(table).select("*").eq("company_id",companyId).order("id").range(offset,offset+499);
        if(error||!data)throw new Error("Unable to read workspace records.");
        result.push(...data as Record<string,unknown>[]);
        if(result.length>10000)throw new Error("Workspace exceeds analysis limit.");
        if(data.length<500)return result;
      }
      throw new Error("Workspace exceeds analysis limit.");
    }
    const [activityRows,facilityRows,supplierRows,initiativeRows,settings]=await Promise.all([
      rows("emission_activities"),rows("facilities"),rows("suppliers"),rows("reduction_initiatives"),
      supabase.from("company_settings").select("seeded_at").eq("company_id",companyId).maybeSingle(),
    ]);
    if(settings.error)throw new Error("Unable to determine sample-data status.");
    const input={activities:activityRows.map(mapActivity),facilities:facilityRows.map(mapFacility),suppliers:supplierRows.map(mapSupplier),initiatives:initiativeRows.map(mapInitiative)};
    const selection=parsed.data.selection??defaultQaiSelection;
    if(selection.facilityId!=="all"&&!input.facilities.some(f=>f.id===selection.facilityId))return NextResponse.json({error:"Invalid facility selection."},{status:400});
    const answer=buildQaiAnswer(input,selection,classifyQaiQuestion(question,selection),parsed.data.locale??"en");
    const source=settings.data?.seeded_at?(de?"Arbeitsbereich enthält Beispieldaten.":"Workspace contains sample data."):(de?"Erfasste Arbeitsbereichsdaten.":"Recorded workspace data.");
    return reply(source+"\n\n"+qaiAnswerText(answer));
  }catch{
    return NextResponse.json({error:de?"Arbeitsbereichsdaten konnten nicht vollständig geladen werden. Nutzen Sie die QAI-Ansicht.":"Workspace records could not be read completely. Use the QAI dashboard view to review loaded records."},{status:503,headers:{"Cache-Control":"no-store"}});
  }
}
