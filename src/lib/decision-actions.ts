import type { ReductionInitiative } from "@/types/carbon";

export type ActionDraft = {
  owner: string;
  dueDate: string | null;
  progress: number;
  notes: string;
  outcome: null | { start: string; end: string; baseline: number; actual: number; evidence: string };
};
export type DecisionAction = ActionDraft & {
  initiativeId: string;
  revision: number;
  reviewed: boolean;
  reviewedAt: string | null;
};
export const blankAction = (): ActionDraft => ({ owner:"",dueDate:null,progress:0,notes:"",outcome:null });
export const todayUtc = () => new Date().toISOString().slice(0,10);

export function validDate(value:unknown): value is string {
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<"1900-01-01"||value>"9999-12-31")return false;
  const d=new Date(value+"T00:00:00Z");
  return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value;
}
const isAmount=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=1e12&&Math.abs(v*100-Math.round(v*100))<0.01;
const bounded=(v:unknown,max:number)=>typeof v==="string"&&v.trim().length<=max;
export function validateActionDraft(value:unknown,today:string):string[] {
  if(!value||typeof value!=="object"||Array.isArray(value))return ["Invalid action data."];
  const d=value as ActionDraft,errors:string[]=[];
  if(!bounded(d.owner,150))errors.push("Owner must be at most 150 characters.");
  if(d.dueDate!==null&&!validDate(d.dueDate))errors.push("Enter a valid due date.");
  if(!Number.isInteger(d.progress)||d.progress<0||d.progress>100)errors.push("Progress must be a whole number between 0 and 100.");
  if(!bounded(d.notes,2000))errors.push("Notes must be at most 2,000 characters.");
  if(d.outcome!==null){
    const o=d.outcome;
    if(!o||typeof o!=="object"||Array.isArray(o)){errors.push("Outcome data is invalid.");return errors;}
    if(!validDate(o.start)||!validDate(o.end)||o.end<o.start||o.end>today)errors.push("Enter a valid completed measurement period.");
    if(!isAmount(o.baseline)||!isAmount(o.actual))errors.push("Enter both comparable EUR costs, 0 or more, with at most two decimal places.");
    if(!bounded(o.evidence,500)||!o.evidence.trim())errors.push("An evidence reference is required.");
  }
  return errors;
}

export function measuredDifference(outcome:ActionDraft["outcome"]):number|null {
  if(!outcome||!isAmount(outcome.baseline)||!isAmount(outcome.actual))return null;
  // Round in cents; a negative result represents a measured increase in cost.
  return (Math.round(outcome.baseline*100)-Math.round(outcome.actual*100))/100;
}
export function sameOutcome(a:ActionDraft["outcome"],b:ActionDraft["outcome"]){
  if(a===null||b===null)return a===b;
  return a.start===b.start&&a.end===b.end&&a.baseline===b.baseline&&a.actual===b.actual&&a.evidence.trim()===b.evidence.trim();
}
export function normalizeDraft(d:ActionDraft):ActionDraft {
  return {owner:d.owner.trim(),dueDate:d.dueDate,progress:d.progress,notes:d.notes.trim(),outcome:d.outcome?{start:d.outcome.start,end:d.outcome.end,baseline:d.outcome.baseline,actual:d.outcome.actual,evidence:d.outcome.evidence.trim()}:null};
}

export function mapDecisionAction(row:Record<string,unknown>):DecisionAction{
  const outcome=row.measurement_start!==null&&row.measurement_start!==undefined&&row.measurement_end!==null&&row.measurement_end!==undefined&&row.baseline_cost_eur!==null&&row.baseline_cost_eur!==undefined&&row.actual_cost_eur!==null&&row.actual_cost_eur!==undefined&&typeof row.evidence_ref==="string"
    ? {start:String(row.measurement_start),end:String(row.measurement_end),baseline:Number(row.baseline_cost_eur),actual:Number(row.actual_cost_eur),evidence:row.evidence_ref}:null;
  const draft:ActionDraft={owner:String(row.owner_name??""),dueDate:row.due_date?String(row.due_date):null,progress:Number(row.progress_pct),notes:String(row.notes??""),outcome};
  // Never silently convert invalid/incomplete data to a zero-valued outcome.
  if(validateActionDraft(draft,todayUtc()).length>0||(!outcome&&[row.measurement_start,row.measurement_end,row.baseline_cost_eur,row.actual_cost_eur,row.evidence_ref].some(v=>v!==null&&v!==undefined)))throw new Error("Invalid action record.");
  return {...draft,initiativeId:String(row.initiative_id),revision:Number(row.revision),reviewed:outcome!==null&&row.outcome_reviewed===true,reviewedAt:row.reviewed_at?String(row.reviewed_at):null};
}
export function buildActionPortfolio(initiatives:ReductionInitiative[],plans:DecisionAction[],today:string){
  const byId=new Map(plans.map(p=>[p.initiativeId,p]));
  const rows=initiatives.map(initiative=>{
    const plan=byId.get(initiative.id)??null;
    const open=initiative.status!=="completed";
    const overdue=!!(open&&plan?.dueDate&&plan.dueDate<today);
    const outcome=plan?.outcome??null;
    return {initiative,plan,open,overdue,unassigned:open&&!plan?.owner.trim(),measured:measuredDifference(outcome),reviewed:outcome!==null&&plan?.reviewed===true};
  });
  return {rows,open:rows.filter(r=>r.open).length,unassigned:rows.filter(r=>r.unassigned).length,overdue:rows.filter(r=>r.overdue).length,outcomes:rows.filter(r=>r.measured!==null).length,reviewed:rows.filter(r=>r.reviewed).length};
}

