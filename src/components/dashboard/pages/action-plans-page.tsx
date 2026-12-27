"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, CalendarClock, CheckCircle2, ClipboardList, Coins, RefreshCw, Search, UserRound, AlertCircle } from "lucide-react";
import { useLocale } from "@/components/i18n/locale-provider";
import { useDashboard } from "@/components/dashboard/providers/dashboard-provider";
import { buildActionPortfolio, blankAction, measuredDifference, normalizeDraft, todayUtc, validateActionDraft, type ActionDraft, type DecisionAction } from "@/lib/decision-actions";
import { buildOpportunityPortfolio } from "@/lib/business-overview";
import type { ReductionInitiative } from "@/types/carbon";

type ActionData={available:boolean;initiatives:ReductionInitiative[];actions:DecisionAction[];canEdit:boolean;canReview:boolean;error?:string};
type SaveAction=(id:string,revision:number,operation:"save"|"review",draft?:ActionDraft)=>Promise<DecisionAction>;
const panel="decision-panel min-w-0 rounded-2xl border p-5";
const field="decision-field min-h-10 w-full rounded-xl border px-3 py-2.5 text-sm";
const secondary="decision-secondary inline-flex items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold";
const primary="decision-primary inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-50";
type Filter="all"|"open"|"unassigned"|"overdue"|"outcomes"|"reviewed";

export function ActionPlansPage(){
 const {locale}=useLocale(),d=useDashboard();
 const [data,setData]=useState<ActionData|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(true);
 const tr=(en:string,de:string)=>locale==="de"?de:en;
 const load=useCallback(async()=>{
  setLoading(true);setError("");setData(null);
  try{
   const res=await fetch("/api/decision-actions",{cache:"no-store"}),body=await res.json();
   if(!res.ok)throw new Error(body.error||"Workspace records could not be loaded.");
   setData(body as ActionData);
  }catch(e){setError(e instanceof Error?e.message:"Unable to load action records.");}finally{setLoading(false);}
 },[]);
 useEffect(()=>{void load();},[load,d.company.id]);
 async function save(id:string,revision:number,operation:"save"|"review",draft?:ActionDraft){
  const res=await fetch("/api/decision-actions",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({initiativeId:id,revision,operation,draft,confirmed:operation==="review"})});
  const body=await res.json();
  if(!res.ok||!body.action)throw new Error(body.error||"Action write could not be confirmed.");
  const action=body.action as DecisionAction;
  setData(prev=>prev?{...prev,actions:[...prev.actions.filter(a=>a.initiativeId!==action.initiativeId),action]}:prev);
  return action;
 }
 if(loading)return <div className={panel} role="status">{tr("Loading action records…","Maßnahmen werden geladen…")}</div>;
 if(!data)return <section className={panel}><h1 className="text-2xl font-semibold text-white">{tr("Action management","Maßnahmenmanagement")}</h1><p role="alert" className="mt-3 text-sm text-[#efc68c]">{error}</p><button type="button" className={secondary+" mt-4"} onClick={()=>void load()}><RefreshCw className="h-4 w-4"/>{tr("Retry","Erneut versuchen")}</button></section>;
 return <ActionPlansContent {...data} sample={d.isSampleData} onSave={data.canEdit?save:undefined} onReload={load}/>;
}

export function ActionPlansContent({initiatives,actions,available=true,canEdit=false,canReview=false,error,preview=false,sample=false,onSave,onReload,today=todayUtc()}:{
 initiatives:ReductionInitiative[];actions:DecisionAction[];available?:boolean;canEdit?:boolean;canReview?:boolean;error?:string;preview?:boolean;sample?:boolean;onSave?:SaveAction;onReload?:()=>Promise<void>;today?:string;
}){
 const {locale}=useLocale(),tr=(en:string,de:string)=>locale==="de"?de:en;
 const money=(v:number|null)=>v===null?"—":new Intl.NumberFormat(locale==="de"?"de-DE":"en-IE",{style:"currency",currency:"EUR",maximumFractionDigits:2}).format(v);
 const portfolio=useMemo(()=>buildActionPortfolio(initiatives,actions,today),[initiatives,actions,today]);
 const estimate=useMemo(()=>new Map(buildOpportunityPortfolio(initiatives).rows.map(r=>[r.id,r.netSaving])),[initiatives]);
 const [filter,setFilter]=useState<Filter>("all"),[query,setQuery]=useState(""),[selected,setSelected]=useState<string|null>(initiatives[0]?.id??null);
 const [message,setMessage]=useState("");
 const row=portfolio.rows.find(r=>r.initiative.id===selected);
 const opportunitiesHref=preview?"/preview-dashboard/opportunities":"/dashboard/reduction-planner";
 const stats=[{id:"open",label:tr("Open initiatives","Offene Maßnahmen"),value:portfolio.open,detail:tr("Planned or in progress","Geplant oder in Umsetzung"),icon:ClipboardList},{id:"unassigned",label:tr("Owner missing","Verantwortliche fehlen"),value:portfolio.unassigned,detail:tr("Open initiatives","Offene Maßnahmen"),icon:UserRound},{id:"overdue",label:tr("Overdue","Überfällig"),value:portfolio.overdue,detail:tr("Open · past due date","Offen · Frist überschritten"),icon:CalendarClock},{id:"reviewed",label:tr("Reviewed outcomes","Geprüfte Ergebnisse"),value:portfolio.reviewed,detail:tr(portfolio.outcomes+" recorded measurements",portfolio.outcomes+" erfasste Messungen"),icon:CheckCircle2}] as const;
 const filtered=portfolio.rows.filter(r=>(filter==="all"||filter==="open"&&r.open||filter==="unassigned"&&r.unassigned||filter==="overdue"&&r.overdue||filter==="outcomes"&&r.measured!==null||filter==="reviewed"&&r.reviewed)&&(!query.trim()||(r.initiative.name+" "+r.initiative.category+" "+(r.plan?.owner??"")).toLowerCase().includes(query.trim().toLowerCase())));
 const state=(s:ReductionInitiative["status"])=>s==="completed"?tr("Completed","Abgeschlossen"):s==="in_progress"?tr("In progress","In Umsetzung"):tr("Planned","Geplant");
 return <div className="space-y-5 text-[#eff4ed]">
  <header className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-[clamp(1.85rem,3vw,2.5rem)] font-semibold tracking-[-0.045em]">{tr("Action management","Maßnahmenmanagement")}</h1><p className="mt-1 text-sm text-[#aeb9ae]">{tr("Turn estimated opportunities into assigned work and recorded financial outcomes.","Geschätzte Potenziale in zugewiesene Aufgaben und erfasste finanzielle Ergebnisse umsetzen.")}</p></div><div className="flex flex-wrap gap-2">{onReload&&<button type="button" className={secondary} onClick={()=>void onReload()}><RefreshCw className="h-4 w-4"/>{tr("Reload","Neu laden")}</button>}<Link className={secondary} href={opportunitiesHref}>{tr("Opportunity portfolio","Maßnahmenportfolio")}<ArrowRight className="h-4 w-4"/></Link></div></header>
  {(!available||preview||sample||!canEdit)&&<div role="status" className="rounded-xl border border-[#6c5b38] bg-[#2b271a] px-4 py-3 text-sm text-[#e9cf9a]">{!available?(error??tr("Action storage unavailable; no changes can be saved.","Maßnahmenspeicher nicht verfügbar; keine Änderungen möglich.")):preview?tr("Read-only demonstration. All owners, dates, costs and review statuses below are illustrative.","Schreibgeschützte Demo. Alle Verantwortlichen, Fristen, Kosten und Prüfstatus sind Beispiele."):sample?tr("Workspace contains sample data. Do not treat sample outcomes as business results.","Arbeitsbereich enthält Beispieldaten. Beispielergebnisse sind keine realen Geschäftsergebnisse."):tr("Read-only access for your workspace role.","Schreibgeschützter Zugriff für Ihre Rolle.")}</div>}
  {message&&<p role="status" className="rounded-xl border border-[#45633c] bg-[#253a24] px-4 py-3 text-sm text-[#b5ef86]">{message}</p>}
  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{stats.map(({id,label,value,detail,icon:Icon})=><button type="button" key={id} disabled={!available&&id!=="open"} onClick={()=>setFilter(f=>f===id?"all":id)} aria-pressed={filter===id} className={panel+" min-h-[132px] text-left transition-colors "+(filter===id?"border-[#82d653] bg-[#26382b]":"hover:border-[#82d653]")+" disabled:opacity-70"}><div className="flex justify-between gap-2"><p className="text-sm text-[#c4cdc3]">{label}</p><Icon className={"h-5 w-5 "+(id==="overdue"?"text-[#efc68c]":"text-[#a8e986]")} aria-hidden/></div><p className="mt-3 text-3xl font-semibold text-white tabular-nums">{available||id==="open"?value:"—"}</p><p className="mt-1 text-xs text-[#aeb9ae]">{available||id==="open"?detail:tr("Storage unavailable","Speicher nicht verfügbar")}</p></button>)}</div>
  <div className="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
   <section className={panel}><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold text-white">{tr("Execution tracker","Umsetzungstracker")}</h2><p className="text-xs mt-1 text-[#aeb9ae]">{tr("Select an initiative to view its action record.","Wählen Sie eine Maßnahme, um den Datensatz anzusehen.")}</p></div><span className="text-xs text-[#aeb9ae]">{filtered.length}/{initiatives.length}</span></div>
    <div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="text-xs text-[#c4cdc3]">{tr("Search","Suche")}<span className="relative mt-1 block"><Search className="absolute left-3 top-3 h-4 w-4" aria-hidden/><input className={field+" pl-9"} value={query} onChange={e=>setQuery(e.target.value)} placeholder={tr("Name or owner","Name oder Verantwortliche")}/></span></label><div><label htmlFor="action-tracker-filter" className="block text-xs text-[#c4cdc3]">{tr("Filter","Filter")}</label><select id="action-tracker-filter" className={field+" mt-1"} value={filter} onChange={e=>setFilter(e.target.value as Filter)}><option value="all">{tr("All initiatives","Alle Maßnahmen")}</option><option value="open">{tr("Open","Offen")}</option><option value="unassigned" disabled={!available}>{tr("Owner missing","Verantwortliche fehlen")}</option><option value="overdue" disabled={!available}>{tr("Overdue","Überfällig")}</option><option value="outcomes" disabled={!available}>{tr("Recorded outcomes","Erfasste Ergebnisse")}</option><option value="reviewed" disabled={!available}>{tr("Reviewed outcomes","Geprüfte Ergebnisse")}</option></select></div></div>
    <div className="mt-4 space-y-2">{filtered.map(r=>{const p=r.plan;return <button type="button" key={r.initiative.id} className={"w-full rounded-xl border p-3 text-left transition-colors "+(selected===r.initiative.id?"border-[#82d653] bg-[#273a2a]":"border-[#3b483d] bg-[#202721] hover:border-[#82d653]")} onClick={()=>{setSelected(r.initiative.id);setMessage("");}} aria-pressed={selected===r.initiative.id}>
      <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><p className="font-semibold break-words text-white">{r.initiative.name}</p><p className="text-xs mt-1 text-[#c4cdc3]">{r.initiative.category} · {state(r.initiative.status)}</p></div><span className="rounded-full border border-[#435b3e] px-2.5 py-1 text-xs font-semibold text-[#b5ef86]">{money(estimate.get(r.initiative.id)??null)} {tr("/yr est.","/J. gesch.")}</span></div>
      <div className="mt-3 grid gap-2 sm:grid-cols-3 text-xs text-[#c4cdc3]"><span><UserRound className="mr-1 inline h-3.5 w-3.5"/>{!available?"—":p?.owner||tr("Unassigned","Nicht zugewiesen")}</span><span className={r.overdue?"text-[#efc68c]":""}><CalendarClock className="mr-1 inline h-3.5 w-3.5"/>{p?.dueDate??"—"}{r.overdue?" · "+tr("Overdue","Überfällig"):""}</span><span><Coins className="mr-1 inline h-3.5 w-3.5"/>{!available?"—":r.measured===null?tr("No outcome","Kein Ergebnis"):money(r.measured)+" · "+(r.reviewed?tr("Reviewed","Geprüft"):tr("Unreviewed","Ungeprüft"))}</span></div>
      <div className="mt-3 flex items-center gap-3"><span className="text-xs text-[#aeb9ae]">{tr("Reported progress","Erfasster Fortschritt")}</span><div className="h-2 flex-1 overflow-hidden rounded-full bg-[#39463b]" aria-hidden><div className="h-full rounded-full bg-[#82d653]" style={{width:(p?.progress??0)+"%"}}/></div><span className="text-xs tabular-nums text-[#c4cdc3]">{p?p.progress+"%":"—"}</span></div>
     </button>})}{!filtered.length&&<p className="p-5 text-sm text-[#aeb9ae]">{tr("No initiatives match these filters.","Keine Maßnahmen entsprechen diesen Filtern.")}</p>}</div>
   </section>
   <section className={panel}>{row?<ActionEditor key={row.initiative.id+":"+String(row.plan?.revision??0)} initiative={row.initiative} plan={row.plan} estimate={estimate.get(row.initiative.id)??null} editable={available&&canEdit&&!!onSave} reviewable={available&&canReview&&!!onSave} available={available} today={today} onSave={onSave} onMessage={setMessage} opportunitiesHref={opportunitiesHref} />:<div className="text-sm text-[#aeb9ae]">{tr("Select an initiative, or create one in the opportunity portfolio.","Wählen Sie eine Maßnahme oder erstellen Sie eine im Maßnahmenportfolio.")}</div>}</section>
  </div>
  <p className="rounded-xl border border-[#4b5033] bg-[#24271a] p-3 text-xs leading-relaxed text-[#d6ddbd]">{tr("Amounts are recorded EUR operating-cost differences, not annualized savings or investment returns. Do not sum outcomes across different periods or overlapping initiatives. Review is a workspace manager’s evidence check, not an independent audit.","Beträge sind erfasste EUR-Betriebskostendifferenzen, keine annualisierten Einsparungen oder Renditen. Ergebnisse unterschiedlicher Zeiträume oder überlappender Maßnahmen nicht addieren. Eine Prüfung ist die Nachweisprüfung durch einen Manager, keine unabhängige Prüfung.")}</p>
 </div>;
}

function ActionEditor({initiative,plan,estimate,editable,reviewable,available,today,onSave,onMessage,opportunitiesHref}:{initiative:ReductionInitiative;plan:DecisionAction|null;estimate:number|null;editable:boolean;reviewable:boolean;available:boolean;today:string;onSave?:SaveAction;onMessage:(s:string)=>void;opportunitiesHref:string}){
 const {locale}=useLocale(),tr=(en:string,de:string)=>locale==="de"?de:en;
 const money=(v:number|null)=>v===null?"—":new Intl.NumberFormat(locale==="de"?"de-DE":"en-IE",{style:"currency",currency:"EUR",maximumFractionDigits:2}).format(v);
 const initial=plan??blankAction();
 const [owner,setOwner]=useState(initial.owner),[due,setDue]=useState(initial.dueDate??""),[progress,setProgress]=useState(initial.progress),[notes,setNotes]=useState(initial.notes);
 const [include,setInclude]=useState(!!initial.outcome),[start,setStart]=useState(initial.outcome?.start??""),[end,setEnd]=useState(initial.outcome?.end??""),[baseline,setBaseline]=useState(initial.outcome?String(initial.outcome.baseline):""),[actual,setActual]=useState(initial.outcome?String(initial.outcome.actual):""),[evidence,setEvidence]=useState(initial.outcome?.evidence??"");
 const [confirmReview,setConfirmReview]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const draft:ActionDraft={owner,dueDate:due||null,progress,notes,outcome:include?{start,end,baseline:baseline.trim()?Number(baseline):NaN,actual:actual.trim()?Number(actual):NaN,evidence}:null};
 const valid=validateActionDraft(draft,today).length===0;
 const dirty=JSON.stringify(normalizeDraft(draft))!==JSON.stringify(normalizeDraft(initial));
 const measured=measuredDifference(draft.outcome),disabled=!editable||busy;
 async function submit(operation:"save"|"review"){
  if(!onSave||busy)return;
  if(operation==="save"&&(!editable||!valid)){setError(validateActionDraft(draft,today).join(" "));return;}
  if(operation==="review"&&(!reviewable||dirty||!confirmReview||!plan?.outcome))return;
  setBusy(true);setError("");
  try{await onSave(initiative.id,plan?.revision??0,operation,operation==="save"?normalizeDraft(draft):undefined);onMessage(operation==="review"?tr("Outcome marked reviewed.","Ergebnis als geprüft markiert."):tr("Action record saved.","Maßnahmendatensatz gespeichert."));}catch(e){setError(e instanceof Error?e.message:"Write could not be confirmed.");}finally{setBusy(false);}
 }
 return <div className="space-y-4">
  <div><p className="text-xs font-semibold text-[#a7e984]">{tr("Selected initiative","Ausgewählte Maßnahme")}</p><h2 className="mt-1 break-words text-xl font-semibold text-white">{initiative.name}</h2><p className="mt-1 text-xs text-[#aeb9ae]">{tr("Estimated net savings / year","Geschätzte Nettoeinsparung/Jahr")}: <span className="font-semibold text-[#b5ef86]">{money(estimate)}</span></p><Link className="mt-2 inline-flex items-center gap-1 text-xs text-[#a7e984] hover:underline" href={opportunitiesHref}>{tr("Manage initiative implementation status","Umsetzungsstatus der Maßnahme verwalten")}<ArrowRight className="h-4 w-4"/></Link></div>
  {!available?<p role="status" className="text-sm text-[#efc68c]">{tr("Action record unavailable.","Maßnahmendatensatz nicht verfügbar.")}</p>:<form className="space-y-4" onSubmit={e=>{e.preventDefault();void submit("save");}}>
   <fieldset disabled={disabled} className="space-y-3">
    <legend className="mb-3 font-semibold text-white">{tr("Ownership & execution","Verantwortung und Umsetzung")}</legend>
    <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs text-[#c4cdc3]">{tr("Responsible person or team","Verantwortliche Person oder Team")}<input className={field+" mt-1"} maxLength={150} value={owner} onChange={e=>setOwner(e.target.value)} placeholder={tr("e.g. Energy manager","z. B. Energiemanager")}/></label><label className="text-xs text-[#c4cdc3]">{tr("Due date","Frist")}<input type="date" className={field+" mt-1"} min="1900-01-01" max="9999-12-31" value={due} onChange={e=>setDue(e.target.value)}/></label></div>
    <label className="block text-xs text-[#c4cdc3]"><span className="flex justify-between gap-2">{tr("Reported progress","Erfasster Fortschritt")}<span className="font-semibold text-[#b5ef86]">{progress}%</span></span><input className="mt-2 w-full accent-[#82d653]" type="range" min={0} max={100} step={1} value={progress} onChange={e=>setProgress(Number(e.target.value))}/></label>
    <label className="block text-xs text-[#c4cdc3]">{tr("Execution notes","Umsetzungsnotizen")}<textarea className={field+" mt-1 resize-y"} rows={3} maxLength={2000} value={notes} onChange={e=>setNotes(e.target.value)} placeholder={tr("Next step, blocker or decision","Nächster Schritt, Hindernis oder Entscheidung")}/></label>
    <p className="text-xs text-[#aeb9ae]">{tr("Owner is a manually recorded label, not an account assignment or notification. Progress does not automatically change initiative status.","Verantwortung ist eine manuelle Angabe, keine Kontozuweisung oder Benachrichtigung. Fortschritt ändert den Maßnahmenstatus nicht automatisch.")}</p>
   </fieldset>
   <fieldset disabled={disabled} className="space-y-3 border-t border-[#39463b] pt-4">
    <legend className="text-sm font-semibold text-white">{tr("Measured financial outcome","Gemessenes finanzielles Ergebnis")}</legend>
    <label className="flex items-start gap-2 text-sm text-[#c4cdc3]"><input type="checkbox" checked={include} onChange={e=>setInclude(e.target.checked)} className="mt-1 accent-[#82d653]"/>{tr("Record a completed measurement period","Abgeschlossenen Messzeitraum erfassen")}</label>
    {include&&<><div className="grid grid-cols-2 gap-3"><label className="text-xs text-[#c4cdc3]">{tr("Period start","Zeitraumbeginn")}<input className={field+" mt-1"} type="date" required min="1900-01-01" max={today} value={start} onChange={e=>setStart(e.target.value)}/></label><label className="text-xs text-[#c4cdc3]">{tr("Period end","Zeitraumende")}<input className={field+" mt-1"} type="date" required min={start||"1900-01-01"} max={today} value={end} onChange={e=>setEnd(e.target.value)}/></label><label className="text-xs text-[#c4cdc3]">{tr("Comparable baseline cost (EUR)","Vergleichbare Basiskosten (EUR)")}<input className={field+" mt-1"} required type="number" min={0} max={1e12} step="0.01" value={baseline} onChange={e=>setBaseline(e.target.value)}/></label><label className="text-xs text-[#c4cdc3]">{tr("Recorded actual cost (EUR)","Erfasste Ist-Kosten (EUR)")}<input className={field+" mt-1"} required type="number" min={0} max={1e12} step="0.01" value={actual} onChange={e=>setActual(e.target.value)}/></label></div>
     <label className="block text-xs text-[#c4cdc3]">{tr("Evidence reference / document ID","Nachweisreferenz / Dokument-ID")}<input required className={field+" mt-1"} maxLength={500} value={evidence} onChange={e=>setEvidence(e.target.value)} placeholder={tr("Invoice or finance record reference","Rechnungs- oder Finanzbelegreferenz")}/></label>
     <div className="rounded-xl border border-[#45633c] bg-[#253a24] p-4"><p className="text-xs text-[#c4cdc3]">{tr("Measured cost difference · selected period","Gemessene Kostendifferenz · ausgewählter Zeitraum")}</p><p className={"mt-2 text-2xl font-semibold tabular-nums "+(measured!==null&&measured<0?"text-[#efc68c]":"text-[#b5ef86]")}>{money(measured)}</p><p className="mt-1 text-xs text-[#aeb9ae]">{tr("Baseline minus actual. Negative means costs increased. Use a comparable scope and include recurring operating costs; exclude one-time implementation costs.","Basis minus Ist. Negativ bedeutet höhere Kosten. Vergleichbaren Umfang und laufende Betriebskosten nutzen; einmalige Umsetzungskosten ausschließen.")}</p></div>
    </>}
   </fieldset>
   {editable&&<button type="submit" disabled={busy||!valid||!dirty} className={primary+" w-full"}>{busy?tr("Saving…","Speichert…"):tr("Save action","Maßnahme speichern")}</button>}
   {error&&<p role="alert" className="rounded-xl border border-[#725329] bg-[#3a2c1e] p-3 text-sm text-[#efc68c]">{error}</p>}
  </form>}
  {available&&plan?.outcome&&<div className="rounded-xl border border-[#39463b] p-3"><p className="flex items-center gap-2 text-sm font-semibold text-white">{plan.reviewed?<CheckCircle2 className="h-4 w-4 text-[#a7e984]"/>:<AlertCircle className="h-4 w-4 text-[#efc68c]"/>}{plan.reviewed?tr("Workspace outcome reviewed","Ergebnis im Arbeitsbereich geprüft"):tr("Outcome awaiting review","Ergebnis wartet auf Prüfung")}</p>{plan.reviewedAt&&<p className="mt-1 text-xs text-[#aeb9ae]">{tr("Review recorded","Prüfung erfasst")}: {plan.reviewedAt.slice(0,10)}</p>}
   {reviewable&&!plan.reviewed&&<><label className="mt-3 flex gap-2 text-xs text-[#c4cdc3]"><input type="checkbox" className="accent-[#82d653]" disabled={dirty||busy} checked={confirmReview} onChange={e=>setConfirmReview(e.target.checked)}/>{tr("I checked the source reference and comparable costs. I understand this is not an independent audit.","Ich habe Nachweisreferenz und vergleichbare Kosten geprüft. Dies ist keine unabhängige Prüfung.")}</label><button type="button" disabled={!confirmReview||dirty||busy} className={primary+" mt-3 w-full"} onClick={()=>void submit("review")}>{tr("Mark outcome reviewed","Ergebnis als geprüft markieren")}</button></>}
   {dirty&&plan.reviewed&&<p className="mt-2 text-xs text-[#efc68c]">{tr("Saving changed measurement data resets the outcome review.","Änderungen der Messdaten setzen die Prüfung zurück.")}</p>}</div>}
 </div>;
}
