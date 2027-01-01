"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, BrainCircuit, CheckCircle2, CircleHelp, Coins, DatabaseZap, Factory, Layers2, Send, ShieldAlert, UsersRound, Zap } from "lucide-react";
import { useLocale } from "@/components/i18n/locale-provider";
import { useDashboard } from "@/components/dashboard/providers/dashboard-provider";
import { buildQaiAnswer, classifyQaiQuestion, type QaiDestination, type QaiInput, type QaiIntent, type QaiSelection } from "@/lib/qai-decision";
import type { CarbonBasis } from "@/lib/business-overview";

const panel="decision-panel rounded-2xl border p-5 min-w-0";
const control="decision-secondary w-full rounded-xl px-3 py-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#82d953]";
const suggestions=[
  {intent:"priorities",en:"What should I focus on first?",de:"Worauf sollte ich mich zuerst konzentrieren?",icon:BrainCircuit},
  {intent:"savings",en:"Where could we save money?",de:"Wo können wir Kosten sparen?",icon:Coins},
  {intent:"risk",en:"What needs data review?",de:"Welche Daten müssen geprüft werden?",icon:ShieldAlert},
  {intent:"suppliers",en:"Which suppliers need attention?",de:"Welche Lieferanten benötigen Aufmerksamkeit?",icon:UsersRound},
  {intent:"energy",en:"How much electricity is recorded?",de:"Wie viel Strom ist erfasst?",icon:Zap},
  {intent:"carbon",en:"What is our recorded footprint?",de:"Wie groß ist unser erfasster CO₂-Fußabdruck?",icon:Factory},
] as const;
const liveLinks:Record<QaiDestination,string>={opportunities:"/dashboard/reduction-planner",suppliers:"/dashboard/suppliers","risk-monitor":"/dashboard/risk-monitor",resources:"/dashboard/resources","carbon-reporting":"/dashboard/carbon-reporting","data-hub":"/dashboard/data-collection"};

export function QaiDecisionPage(){
  const d=useDashboard();
  if(d.loading)return <div className={panel} role="status">QAI · Loading workspace…</div>;
  return <QaiDecisionContent activities={d.activities} suppliers={d.suppliers} facilities={d.facilities} initiatives={d.reductionInitiatives} reportingYear={d.company.reportingYear} source={d.dataMode==="local"?"local":d.dataMode==="demo"?"demo":"workspace"} sample={d.isSampleData} />;
}

export function QaiDecisionContent({activities,suppliers,facilities,initiatives,reportingYear,source,sample=false}:QaiInput & {reportingYear:number;source:"workspace"|"local"|"demo";sample?:boolean}){
  const {locale}=useLocale();
  const de=locale==="de", tr=(en:string,dt:string)=>de?dt:en;
  // Live workspaces start at all recorded periods; demo retains its chosen reporting year.
  const [year,setYear]=useState(source==="demo"?String(reportingYear):"all");
  const [facilityId,setFacilityId]=useState("all");
  const [basis,setBasis]=useState<CarbonBasis>("location_based");
  const [active,setActive]=useState<QaiIntent>("priorities");
  const [question,setQuestion]=useState("");
  const [submitted,setSubmitted]=useState("");
  const years=[...new Set([String(reportingYear),...activities.map(a=>a.period?.slice(0,4)).filter(y=>/^\d{4}$/.test(y))])].sort().reverse();
  const selection:QaiSelection={year,facilityId,basis};
  const currentIntent=submitted?classifyQaiQuestion(submitted,selection):active;
  const answer=useMemo(()=>buildQaiAnswer({activities,suppliers,facilities,initiatives},{year,facilityId,basis},currentIntent,locale),[activities,suppliers,facilities,initiatives,year,facilityId,basis,currentIntent,locale]);
  const href=(dest:QaiDestination)=>source==="demo"?"/preview-dashboard/"+dest:liveLinks[dest];
  const sourceLabel=source==="demo"?tr("Illustrative demo data","Beispieldaten"):source==="local"?tr("Local data · not database-confirmed","Lokale Daten · nicht datenbankbestätigt"):sample?tr("Loaded workspace · contains sample data","Geladener Arbeitsbereich · enthält Beispieldaten"):tr("Loaded workspace records","Geladene Arbeitsbereichsdaten");
  function ask(intent:QaiIntent){setActive(intent);setSubmitted("");setQuestion("");}
  return <div className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#45633c] bg-[#213b25] text-[#a7e984]"><BrainCircuit className="h-6 w-6" aria-hidden/></span><h1 className="text-3xl font-semibold tracking-tight text-white md:text-[34px]">QAI Decision Intelligence</h1></div><p className="mt-2 text-sm text-[#aeb9ae]">{tr("Find savings, understand data gaps and decide what to review next.","Einsparmöglichkeiten finden, Datenlücken verstehen und nächste Schritte planen.")}</p></div>
      <span className="rounded-xl border border-[#45633c] px-3 py-2 text-xs font-semibold text-[#b5ef86]"><CheckCircle2 className="mr-1.5 inline h-4 w-4" aria-hidden/>{tr("Read-only · data rules","Schreibgeschützt · Datenregeln")}</span>
    </header>
    <section className="decision-savings-hero rounded-2xl border border-[#40563b] p-5 flex flex-wrap items-center justify-between gap-4">
      <div><p className="text-xs font-semibold uppercase tracking-widest text-[#a7e984]">{tr("Data context","Datenkontext")}</p><h2 className="mt-1 text-xl font-semibold text-[#e3fadb]">{sourceLabel}</h2><p className="mt-1 text-xs leading-relaxed text-[#c4cdc3]">{tr("Derived in this view from existing records. No external model calls, forecasts or automated decisions.","In dieser Ansicht aus bestehenden Datensätzen abgeleitet. Keine externen Modellaufrufe, Prognosen oder automatischen Entscheidungen.")}</p></div>
      <div className="flex flex-wrap gap-2">{[[activities.length,tr("activities","Aktivitäten")],[initiatives.length,tr("initiatives","Maßnahmen")],[suppliers.length,tr("suppliers","Lieferanten")]].map(([value,label])=><div key={String(label)} className="rounded-xl bg-[#15231a]/70 px-4 py-2.5"><p className="text-xl font-semibold text-white tabular-nums">{value}</p><p className="text-xs text-[#bac9b7]">{label}</p></div>)}</div>
    </section>
    <div className={panel}>
      <div className="flex items-center gap-2 text-sm font-semibold text-white"><Layers2 className="h-4 w-4 text-[#a7e984]" aria-hidden/>{tr("Inventory filters","Inventarfilter")}</div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-xs text-[#c4cdc3]"><span>{tr("Period","Zeitraum")}</span><select aria-label={tr("Period","Zeitraum")} className={control} value={year} onChange={e=>setYear(e.target.value)}><option value="all">{tr("All periods","Alle Zeiträume")}</option>{years.map(y=><option key={y} value={y}>{y}</option>)}</select></label>
        <label className="space-y-1 text-xs text-[#c4cdc3]"><span>{tr("Facility","Standort")}</span><select aria-label={tr("Facility","Standort")} className={control} value={facilityId} onChange={e=>setFacilityId(e.target.value)}><option value="all">{tr("All facilities","Alle Standorte")}</option>{facilities.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
        <label className="space-y-1 text-xs text-[#c4cdc3]"><span>{tr("Scope 2 basis","Scope-2-Methode")}</span><select aria-label={tr("Scope 2 basis","Scope-2-Methode")} className={control} value={basis} onChange={e=>setBasis(e.target.value as CarbonBasis)}><option value="location_based">{tr("Location-based","Standortbezogen")}</option><option value="market_based">{tr("Market-based","Marktbezogen")}</option><option value="other">{tr("Other methods","Andere Methoden")}</option></select></label>
      </div>
      <p className="mt-2 text-xs text-[#aeb9ae]">{tr("Savings and supplier summaries are workspace-wide; inventory reviews follow period and facility, and emissions and electricity also follow Scope 2 basis.","Einsparungen und Lieferanten sind arbeitsbereichsweit; Inventarprüfungen folgen Zeitraum und Standort, Emissionen und Strom zusätzlich der Scope-2-Methode.")}</p>
    </div>
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
      <section className={panel+" space-y-4"}>
        <h2 className="text-lg font-semibold text-white">{tr("Ask QAI","QAI fragen")}</h2>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{suggestions.map(({intent,en,de:dt,icon:Icon})=><button key={intent} type="button" onClick={()=>ask(intent)} aria-pressed={!submitted&&active===intent} className={"flex min-h-[70px] items-center gap-2 rounded-xl border p-3 text-left text-sm leading-snug transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#82d953] "+(!submitted&&active===intent?"border-[#82d953] bg-[#28402a] text-[#e3fadb]":"border-[#39463b] bg-[#202721] text-[#dbe2d9] hover:border-[#82d953]")}><Icon className="h-5 w-5 shrink-0 text-[#a7e984]" aria-hidden/>{tr(en,dt)}</button>)}</div>
        <form onSubmit={e=>{e.preventDefault();const q=question.trim();if(q){setSubmitted(q);setQuestion("");}}} className="flex gap-2"><label className="sr-only" htmlFor="qai-question">{tr("Question","Frage")}</label><input id="qai-question" className={control+" min-w-0 flex-1"} maxLength={400} value={question} onChange={e=>setQuestion(e.target.value)} placeholder={tr("Ask about savings, risks or recorded emissions…","Fragen zu Einsparungen, Risiken oder Emissionen…")} /><button type="submit" disabled={!question.trim()} className="flex shrink-0 items-center gap-2 rounded-xl bg-[#82d953] px-4 text-sm font-semibold text-[#12200e] disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#82d953]"><Send className="h-4 w-4" aria-hidden/>{tr("Ask","Fragen")}</button></form>
        <p className="text-xs text-[#aeb9ae]">{tr("Topic-based analysis · use the suggested questions or supported topics. Questions are not sent to an external AI service.","Themenbasierte Analyse · nutzen Sie vorgeschlagene Fragen oder unterstützte Themen. Keine Weitergabe an externe KI-Dienste.")}</p>
        <div aria-live="polite" className="border-t border-[#39463b] pt-4 space-y-4">
          {submitted&&<p className="ml-auto max-w-[90%] break-words rounded-xl border border-[#40563b] bg-[#263329] px-3 py-2 text-sm text-[#dbe5d8]">{submitted}</p>}
          <div className="flex items-start gap-3"><span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#263c28] text-[#a7e984]"><BrainCircuit className="h-5 w-5" aria-hidden/></span><div><h2 className="text-xl font-semibold text-white">{answer.title}</h2><p className="mt-2 text-sm leading-relaxed text-[#c4cdc3]">{answer.summary}</p></div></div>
          {answer.metrics.length>0&&<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{answer.metrics.map(m=><div className="rounded-xl border border-[#39463b] bg-[#202721] p-4" key={m.label}><p className="text-xs text-[#c4cdc3]">{m.label}</p><p className="mt-2 break-words text-2xl font-semibold tracking-tight text-[#c1f4a5] tabular-nums">{m.value}</p><p className="mt-1 text-xs leading-relaxed text-[#aeb9ae]">{m.detail}</p></div>)}</div>}
          {answer.evidence.length>0&&<div><h3 className="mb-2 text-sm font-semibold text-white">{tr("Source records","Quelldatensätze")}</h3><div className="divide-y divide-[#39463b] rounded-xl border border-[#39463b]">{answer.evidence.map(ev=><div className="flex flex-wrap items-center justify-between gap-2 p-3" key={ev.destination+ev.reference}><div className="min-w-0 flex-1"><p className="break-words text-sm font-semibold text-white">{ev.name}</p><p className="mt-1 text-xs text-[#aeb9ae]">{ev.detail}</p><p className="mt-0.5 break-all text-[11px] text-[#aeb9ae]">ID: {ev.reference}</p></div><Link className="inline-flex items-center gap-1 text-xs font-semibold text-[#a7e984] hover:underline" href={href(ev.destination)}>{tr("Open list","Liste öffnen")}<ArrowRight className="h-4 w-4" aria-hidden/></Link></div>)}</div></div>}
          <div className="space-y-1 rounded-xl border border-[#454e38] bg-[#252a20] p-3 text-xs leading-relaxed text-[#c4cec0]">{answer.notes.map(note=><p key={note}>{note}</p>)}</div>
        </div>
      </section>
      <aside className="space-y-4">
        <section className={panel}><div className="flex items-center gap-2"><ArrowRight className="h-5 w-5 text-[#a7e984]" aria-hidden/><h2 className="text-lg font-semibold text-white">{tr("Next actions","Nächste Schritte")}</h2></div><Link href={source==="demo"?"/preview-dashboard/action-plans":"/dashboard/action-plans"} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#a7e984] hover:underline">{tr("Track initiative execution","Umsetzung verfolgen")}<ArrowRight className="h-4 w-4"/></Link><div className="mt-3 space-y-2">{answer.actions.map(action=><Link key={action.label} href={href(action.destination)} className="block rounded-xl border border-[#39463b] bg-[#202721] p-3 hover:border-[#82d953] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#82d953]"><div className="flex items-start justify-between gap-2"><p className="text-sm font-semibold text-[#e4eee1]">{action.label}</p><ArrowRight className="h-4 w-4 shrink-0 text-[#a7e984]" aria-hidden/></div><p className="mt-1 text-xs leading-relaxed text-[#aeb9ae]">{action.detail}</p></Link>)}</div></section>
        <section className={panel}><h2 className="flex items-center gap-2 text-sm font-semibold text-white"><CircleHelp className="h-4 w-4 text-[#a7e984]" aria-hidden/>{tr("How QAI works","So funktioniert QAI")}</h2><p className="mt-2 text-xs leading-relaxed text-[#c4cdc3]">{tr("QAI reuses the same calculations and review criteria as the dashboard. Source links open lists for manual review; no record is edited, approved or created.","QAI nutzt die Berechnungen und Prüfkriterien des Dashboards. Quellenlinks öffnen Listen zur manuellen Prüfung; keine Datensätze werden bearbeitet, freigegeben oder erstellt.")}</p><Link href={href("data-hub")} className="mt-3 inline-flex items-center gap-2 text-xs font-semibold text-[#a7e984] hover:underline"><DatabaseZap className="h-4 w-4" aria-hidden/>{tr("Open Data Hub","Daten-Hub öffnen")}</Link></section>
      </aside>
    </div>
  </div>;
}
